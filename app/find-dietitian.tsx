import { useCallback, useEffect, useState } from 'react';
import { Share, View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, ActivityIndicator, Alert, RefreshControl, Modal } from 'react-native';
import StarRating from '../components/StarRating';
import { fetchDietitianScores, trustColor, DietitianScore } from '../lib/dietitianScores';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { hasHealthConsent, recordHealthConsent } from '../lib/consent';
import { useTranslation } from '../lib/i18n/i18n';
import { friendlyError } from '../lib/useOnline';
import { track } from '../lib/analytics';
import { dietitianLink } from '../lib/dietitianSlug';

type Dietitian = { id: string; username: string; display_name: string | null; bio: string | null; specialty: string | null; title?: string | null; specialties?: string[]; languages?: string[]; country?: string | null; session_price?: number | null; price_currency?: string | null; slug?: string | null; verified?: boolean };
type Status = 'pending' | 'approved' | 'rejected';

export default function FindDietitian({ hideBack }: { hideBack?: boolean } = {}) {
  const { profile } = useAuth();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [dietitians, setDietitians] = useState<Dietitian[]>([]);
  const [statusById, setStatusById] = useState<Record<string, Status>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scores, setScores] = useState<Map<string, DietitianScore>>(new Map());
  const [myReviews, setMyReviews] = useState<Record<string, { rating: number; comment: string | null }>>({});
  const [rateTarget, setRateTarget] = useState<Dietitian | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [favOnly, setFavOnly] = useState(false);
  const [country, setCountry] = useState('');
  const [language, setLanguage] = useState('');
  const [specialty, setSpecialty] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    const [scoreMap, reviewsRes] = await Promise.all([
      fetchDietitianScores(),
      supabase.from('dietitian_reviews').select('dietitian_id, rating, comment').eq('client_id', profile.id),
    ]);
    setScores(scoreMap);
    setMyReviews(
      Object.fromEntries((reviewsRes.data || []).map((r: any) => [r.dietitian_id, { rating: r.rating, comment: r.comment }]))
    );
    const [list, mine] = await Promise.all([
      // Directory RPC returns VERIFIED dietitians only (server-side); filters are applied there too.
      supabase.rpc('search_dietitians', {
        p_query: search.trim() || null,
        p_country: country.trim().toUpperCase() || null,
        p_language: language.trim().toLowerCase() || null,
        p_specialty: specialty.trim().toLowerCase() || null,
        p_limit: 100,
      }),
      supabase.from('dietitian_clients').select('dietitian_id, status').eq('client_id', profile.id),
    ]);
    const favRes = await supabase.from('dietitian_favorites').select('dietitian_id').eq('user_id', profile.id);
    setFavs(new Set((favRes.data || []).map((r: any) => r.dietitian_id)));
    let rows: any[] = (list.data || []) as any[];
    if (list.error) {
      // Migration not applied yet: keep the original behaviour (plain role='dietitian' listing).
      const old = await supabase.from('profiles').select('id, username, display_name, bio, specialty').eq('role', 'dietitian').limit(100);
      rows = old.data || [];
    }
    setDietitians(rows.filter((d: any) => d.id !== profile.id).map((d) => ({ ...d, specialty: d.title || (d.specialties || [])[0] || null })) as Dietitian[]);
    setStatusById(Object.fromEntries((mine.data || []).map((r: any) => [r.dietitian_id, r.status as Status])));
    setLoading(false);
  }, [profile, search, country, language, specialty]);

  useEffect(() => {
    const h = setTimeout(load, 350);
    return () => clearTimeout(h);
  }, [load]);

  const toggleFav = async (d: Dietitian) => {
    if (!profile) return;
    const on = favs.has(d.id);
    setFavs((prev) => {
      const n = new Set(prev);
      on ? n.delete(d.id) : n.add(d.id);
      return n;
    });
    if (on) await supabase.from('dietitian_favorites').delete().match({ user_id: profile.id, dietitian_id: d.id });
    else await supabase.from('dietitian_favorites').insert({ user_id: profile.id, dietitian_id: d.id });
  };

  const shareProfile = (d: Dietitian) => {
    Share.share({ message: `${d.display_name || d.username}: ${dietitianLink(d.slug || d.id)}` }).catch(() => {});
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const sendRequest = (d: Dietitian) => {
    Alert.alert(t('care.confirm_title'), t('care.confirm_body'), [
      { text: t('care.confirm_cancel'), style: 'cancel' },
      { text: t('care.confirm_send'), onPress: () => doSendRequest(d) },
    ]);
  };

  const doSendRequest = async (d: Dietitian) => {
    if (!profile) return;
    if (!(await hasHealthConsent(profile.id))) await recordHealthConsent(profile.id);
    setBusyId(d.id);
    const { error } = await supabase
      .from('dietitian_clients')
      .insert({ dietitian_id: d.id, client_id: profile.id, status: 'pending' });
    setBusyId(null);

    // 23505 = a request already exists (unique dietitian/client pair): just reflect it.
    if (error && error.code !== '23505') {
      Alert.alert(t('common.error'), friendlyError(error.message, t));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStatusById((s) => ({ ...s, [d.id]: s[d.id] || 'pending' }));
    if (!error) {
      track.dietitianRequestSent();
      Alert.alert(t('dietitianCare.request_sent'), t('dietitianCare.request_sent_msg'));
    }
  };

  const openRate = (d: Dietitian) => {
    const mine = myReviews[d.id];
    setRating(mine?.rating || 0);
    setComment(mine?.comment || '');
    setRateTarget(d);
  };

  const saveReview = async () => {
    if (!profile || !rateTarget) return;
    if (rating < 1) {
      Alert.alert(t('common.error'), t('dietitianCare.rate_pick'));
      return;
    }
    setSavingReview(true);
    // upsert on the unique (dietitian, client) pair: first rating inserts, later ones edit it.
    const { error } = await supabase.from('dietitian_reviews').upsert(
      { dietitian_id: rateTarget.id, client_id: profile.id, rating, comment: comment.trim() || null },
      { onConflict: 'dietitian_id,client_id' }
    );
    setSavingReview(false);
    if (error) {
      Alert.alert(t('common.error'), friendlyError(error.message, t) || t('dietitianCare.rate_failed'));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setRateTarget(null);
    Alert.alert(t('common.success'), t('dietitianCare.rate_saved'));
    load();
  };

  const q = search.trim().toLowerCase();
  // Highest trust score first; the score itself rises with ratings.
  const filtered = dietitians
    .filter((d) => !favOnly || favs.has(d.id))
    .filter((d) => !q || `${d.display_name || ''} ${d.username} ${d.specialty || ''}`.toLowerCase().includes(q))
    .sort((a, b) => (scores.get(b.id)?.trust_score ?? 0) - (scores.get(a.id)?.trust_score ?? 0));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={[styles.header, hideBack && { paddingHorizontal: 20, paddingTop: 12 }]}>
        {!hideBack && (
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#1F2A24" />
          </TouchableOpacity>
        )}
        <Text style={styles.title}>{t('dietitianCare.find_title')}</Text>
      </View>

      <TextInput
        style={styles.search}
        placeholder={t('dietitianCare.find_search')}
        placeholderTextColor="#9AA195"
        value={search}
        onChangeText={setSearch}
      />

      <Text style={styles.disclaimer}>{t('platform.disclaimer')}</Text>
      <View style={styles.filters}>
        <TextInput style={styles.chipInput} value={country} onChangeText={setCountry} placeholder={t('platform.filter_country')} placeholderTextColor="#9AA195" maxLength={2} autoCapitalize="characters" />
        <TextInput style={styles.chipInput} value={language} onChangeText={setLanguage} placeholder={t('platform.filter_language')} placeholderTextColor="#9AA195" autoCapitalize="none" maxLength={5} />
        <TextInput style={[styles.chipInput, { flex: 1.5 }]} value={specialty} onChangeText={setSpecialty} placeholder={t('platform.filter_specialty')} placeholderTextColor="#9AA195" autoCapitalize="none" />
        <TouchableOpacity style={[styles.favFilter, favOnly && { backgroundColor: '#FBE4E4' }]} onPress={() => setFavOnly(!favOnly)} accessibilityLabel={t('platform.fav_only')}>
          <Ionicons name={favOnly ? 'heart' : 'heart-outline'} size={18} color="#D64545" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#2E7D5B" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(d) => d.id}
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2E7D5B" />}
          ListEmptyComponent={<Text style={styles.empty}>{t('dietitianCare.find_empty')}</Text>}
          renderItem={({ item }) => {
            const status = statusById[item.id];
            const score = scores.get(item.id);
            return (
              <View style={styles.card}>
                <View style={styles.row}>
                  <TouchableOpacity activeOpacity={0.7} style={styles.avatar} onPress={() => router.push(`/user/${item.id}` as any)}>
                    <Text style={styles.avatarText}>{(item.display_name || item.username)[0].toUpperCase()}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.7} style={{ flex: 1 }} onPress={() => router.push(`/user/${item.id}` as any)}>
                    <Text style={styles.name}>{item.display_name || item.username}</Text>
                    {!!item.verified && <Text style={styles.verified}>{t('platform.verified')}</Text>}
                    {!!item.specialty && <Text style={styles.specialty}>{item.specialty}</Text>}
                    <View style={styles.ratingRow}>
                      <StarRating value={score?.avg_rating || 0} size={15} />
                      <Text style={styles.ratingText}>
                        {score && score.review_count > 0
                          ? `${score.avg_rating.toFixed(1)} · ${t('dietitianCare.reviews_n', { n: score.review_count })}`
                          : t('dietitianCare.no_reviews')}
                      </Text>
                    </View>
                    {!!score && score.referral_count > 0 && (
                      <Text style={styles.referralBadge}>{score.referral_count} {t('referral.invited')}</Text>
                    )}
                  </TouchableOpacity>
                  {score && (
                    <View style={[styles.trustPill, { borderColor: trustColor(score.trust_score) }]}>
                      <Text style={[styles.trustValue, { color: trustColor(score.trust_score) }]}>{score.trust_score}</Text>
                      <Text style={styles.trustLabel}>{t('dietitianCare.trust')}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.actionsLine}>
                  {item.session_price != null && (
                    <Text style={styles.price}>{t('platform.price_from', { price: `${item.session_price} ${item.price_currency || ''}`.trim() })}</Text>
                  )}
                  <View style={{ flex: 1 }} />
                  <TouchableOpacity onPress={() => toggleFav(item)} style={styles.iconBtn} accessibilityLabel="favorite">
                    <Ionicons name={favs.has(item.id) ? 'heart' : 'heart-outline'} size={20} color="#D64545" />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => shareProfile(item)} style={styles.iconBtn} accessibilityLabel={t('platform.share_profile')}>
                    <Ionicons name="share-social-outline" size={20} color="#6B7468" />
                  </TouchableOpacity>
                </View>
                {!!item.bio && <Text style={styles.bio} numberOfLines={3}>{item.bio}</Text>}

                {status ? (
                  <View style={[styles.badge, status === 'approved' && styles.badgeOk, status === 'rejected' && styles.badgeNo]}>
                    <Text style={styles.badgeText}>{t(`dietitianCare.st_${status}`)}</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[styles.requestBtn, busyId === item.id && { opacity: 0.5 }]}
                    disabled={busyId === item.id}
                    onPress={() => sendRequest(item)}
                  >
                    <Text style={styles.requestText}>{t('dietitianCare.request')}</Text>
                  </TouchableOpacity>
                )}

                {status === 'approved' && (
                  <TouchableOpacity style={styles.rateBtn} onPress={() => openRate(item)}>
                    <Ionicons name="star" size={14} color="#D9822B" />
                    <Text style={styles.rateText}>
                      {myReviews[item.id] ? t('dietitianCare.rate_edit') : t('dietitianCare.rate')}
                    </Text>
                  </TouchableOpacity>
                )}
                {status === 'approved' && (
                  <TouchableOpacity
                    style={[styles.rateBtn, { borderColor: '#E6E0D6' }]}
                    onPress={() => router.push({ pathname: '/share-card' as any, params: { variant: 'together', partnerId: item.id } })}
                  >
                    <Ionicons name="people" size={14} color="#D64545" />
                    <Text style={[styles.rateText, { color: '#1F2A24' }]}>{t('share.v_together')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}

      <Modal visible={!!rateTarget} transparent animationType="fade" onRequestClose={() => setRateTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('dietitianCare.rate_title')}</Text>
            <Text style={styles.modalName}>{rateTarget?.display_name || rateTarget?.username}</Text>
            <View style={{ alignItems: 'center', marginVertical: 14 }}>
              <StarRating value={rating} size={38} onChange={setRating} />
            </View>
            <TextInput
              style={styles.commentInput}
              placeholder={t('dietitianCare.rate_ph')}
              placeholderTextColor="#9AA195"
              value={comment}
              onChangeText={setComment}
              multiline
              maxLength={500}
            />
            <Text style={styles.trustInfo}>{t('dietitianCare.trust_info')}</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setRateTarget(null)}>
                <Text style={styles.cancelText}>{t('dietitianCare.rate_cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, savingReview && { opacity: 0.5 }]}
                disabled={savingReview}
                onPress={saveReview}
              >
                <Text style={styles.saveText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  disclaimer: { color: '#6B7468', fontSize: 11.5, marginHorizontal: 20, marginTop: 6 },
  filters: { flexDirection: 'row', gap: 8, marginHorizontal: 20, marginTop: 8, alignItems: 'center' },
  chipInput: { flex: 1, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6E0D6', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, color: '#1F2A24', fontSize: 12 },
  favFilter: { width: 38, height: 38, borderRadius: 10, borderWidth: 1, borderColor: '#E6E0D6', alignItems: 'center', justifyContent: 'center' },
  verified: { color: '#2E7D5B', fontSize: 12, fontWeight: '600' },
  actionsLine: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  price: { color: '#6B7468', fontSize: 12, fontWeight: '700' },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1, backgroundColor: '#FAF7F2' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  backBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  title: { color: '#1F2A24', fontSize: 22, fontWeight: '700' },
  search: { marginHorizontal: 20, marginTop: 4, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6E0D6', borderRadius: 12, padding: 14, color: '#1F2A24' },
  empty: { color: '#6B7468', textAlign: 'center', marginTop: 40, fontSize: 14 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6E0D6', borderRadius: 18, padding: 16, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#E5F1EA', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#2E7D5B', fontSize: 18, fontWeight: '900' },
  name: { color: '#1F2A24', fontSize: 16, fontWeight: '700' },
  specialty: { color: '#2E7D5B', fontSize: 13, fontWeight: '600', marginTop: 2 },
  bio: { color: '#6B7468', fontSize: 13, marginTop: 10 },
  requestBtn: { backgroundColor: '#2E7D5B', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  requestText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  badge: { backgroundColor: '#f59e0b22', borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 12 },
  badgeOk: { backgroundColor: '#10b98122' },
  badgeNo: { backgroundColor: '#ef444422' },
  badgeText: { color: '#1F2A24', fontSize: 13, fontWeight: '600' },
  referralBadge: { color: '#6B7468', fontSize: 12, fontWeight: '600', marginTop: 4 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  ratingText: { color: '#6B7468', fontSize: 11, fontWeight: '600' },
  trustPill: { borderWidth: 1, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10, alignItems: 'center', minWidth: 58 },
  trustValue: { fontSize: 18, fontWeight: '900' },
  trustLabel: { color: '#6B7468', fontSize: 9, fontWeight: '800', textTransform: 'uppercase' },
  rateBtn: { flexDirection: 'row', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: '#E3C27A', borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 8 },
  rateText: { color: '#8A5A00', fontSize: 13, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(20,28,24,0.45)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#E6E0D6' },
  modalTitle: { color: '#1F2A24', fontSize: 16, fontWeight: '900', textAlign: 'center' },
  modalName: { color: '#2E7D5B', fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  commentInput: { backgroundColor: '#FAF7F2', borderWidth: 1, borderColor: '#E6E0D6', borderRadius: 12, padding: 12, color: '#1F2A24', minHeight: 80, textAlignVertical: 'top' },
  trustInfo: { color: '#6B7468', fontSize: 11, marginTop: 10 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: '#FFFFFF' },
  cancelText: { color: '#6B7468', fontWeight: '800' },
  saveBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: '#2E7D5B' },
  saveText: { color: '#fff', fontWeight: '900' },
});
