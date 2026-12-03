import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { useTranslation } from '../../lib/i18n/i18n';
import { friendlyError } from '../../lib/useOnline';
import { hasHealthConsent, recordHealthConsent } from '../../lib/consent';
import StarRating from '../../components/StarRating';
import { fetchDietitianScores, trustColor, DietitianScore } from '../../lib/dietitianScores';

type Review = { id: string; rating: number; comment: string | null; client_id: string };

type PublicProfile = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  specialty: string | null;
  role: string | null;
  current_streak: number | null;
  longest_streak: number | null;
};

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile: me } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [user, setUser] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [score, setScore] = useState<DietitianScore | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected' | null>(null);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, username, display_name, bio, specialty, role, current_streak, longest_streak')
        .eq('id', id)
        .maybeSingle();
      setUser((data as PublicProfile) || null);
      setLoading(false);
      if ((data as PublicProfile | null)?.role === 'dietitian') {
        const [scores, rev, rel] = await Promise.all([
          fetchDietitianScores(),
          supabase.from('dietitian_reviews').select('id, rating, comment, client_id').eq('dietitian_id', id).order('created_at', { ascending: false }).limit(10),
          me ? supabase.from('dietitian_clients').select('status').eq('dietitian_id', id).eq('client_id', me.id).maybeSingle() : Promise.resolve({ data: null } as any),
        ]);
        setScore(scores.get(id) || null);
        const rows = (rev.data || []) as Review[];
        setReviews(rows);
        setStatus(((rel as any).data?.status as any) || null);
        if (rows.length) {
          const { data: ps } = await supabase.from('profiles').select('id, display_name, username').in('id', rows.map((r) => r.client_id));
          setNames(Object.fromEntries((ps || []).map((p: any) => [p.id, p.display_name || p.username])));
        }
      }
    })();
  }, [id]);

  const requestDietitian = () => {
    if (!me || !user || requesting) return;
    Alert.alert(t('care.confirm_title'), t('care.confirm_body'), [
      { text: t('care.confirm_cancel'), style: 'cancel' },
      { text: t('care.confirm_send'), onPress: doRequestDietitian },
    ]);
  };

  const doRequestDietitian = async () => {
    if (!me || !user || requesting) return;
    setRequesting(true);
    if (!(await hasHealthConsent(me.id))) await recordHealthConsent(me.id);
    const { error } = await supabase.from('dietitian_clients').insert({ dietitian_id: user.id, client_id: me.id, status: 'pending' });
    setRequesting(false);
    // 23505 = a request already exists: just reflect it.
    if (error && error.code !== '23505') {
      Alert.alert(t('common.error'), friendlyError(error.message, t));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStatus((s) => s || 'pending');
    if (!error) Alert.alert(t('dietitianCare.request_sent'), t('dietitianCare.request_sent_msg'));
  };

  // The chat route expects a conversation id: find the existing one or create it.
  const openChat = async () => {
    if (!me || !user || opening) return;
    setOpening(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const { data: existing } = await supabase
        .from('conversations')
        .select('id')
        .or(
          `and(participant_1.eq.${me.id},participant_2.eq.${user.id}),and(participant_1.eq.${user.id},participant_2.eq.${me.id})`
        )
        .limit(1);
      let conversationId = existing?.[0]?.id;
      if (!conversationId) {
        const { data: created, error } = await supabase
          .from('conversations')
          .insert({ participant_1: me.id, participant_2: user.id })
          .select('id')
          .single();
        if (error) throw error;
        conversationId = created.id;
      }
      router.push(`/chat/${conversationId}` as any);
    } catch (err: any) {
      Alert.alert(t('common.error'), friendlyError(err?.message, t) || t('userProfile.chat_failed'));
    } finally {
      setOpening(false);
    }
  };

  const name = user?.display_name || user?.username || '?';
  const isMe = !!me && user?.id === me.id;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#1F2A24" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('userProfile.title')}</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#2E7D5B" /></View>
      ) : !user ? (
        <View style={styles.center}><Text style={styles.muted}>{t('userProfile.not_found')}</Text></View>
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{name[0].toUpperCase()}</Text>
          </View>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.handle}>@{user.username}</Text>
          {user.role === 'dietitian' && (
            <View style={styles.badge}>
              <Ionicons name="medkit" size={12} color="#2E7D5B" />
              <Text style={styles.badgeText}>{t('feed2.badge_dietitian')}</Text>
            </View>
          )}
          {!!user.specialty && <Text style={styles.specialty}>{user.specialty}</Text>}
          {!!user.bio && <Text style={styles.bio}>{user.bio}</Text>}

          {user.role !== 'dietitian' && (
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Ionicons name="flame" size={22} color="#D9822B" />
              <Text style={styles.statVal}>{user.current_streak || 0}</Text>
              <Text style={styles.statLbl}>{t('userProfile.current_streak')}</Text>
            </View>
            <View style={styles.stat}>
              <Ionicons name="trophy" size={22} color="#D9822B" />
              <Text style={styles.statVal}>{user.longest_streak || 0}</Text>
              <Text style={styles.statLbl}>{t('userProfile.longest_streak')}</Text>
            </View>
          </View>
          )}

          {user.role === 'dietitian' && (
            <View style={styles.dtBox}>
              <View style={styles.dtStats}>
                <View style={styles.dtStat}>
                  <Text style={styles.dtStatVal}>{score && score.review_count > 0 ? score.avg_rating.toFixed(1) : '-'}</Text>
                  <StarRating value={score?.avg_rating || 0} size={13} />
                  <Text style={styles.dtStatLbl}>{score ? t('dietitianCare.reviews_n', { n: score.review_count }) : t('dietitianCare.no_reviews')}</Text>
                </View>
                <View style={styles.dtStat}>
                  <Text style={[styles.dtStatVal, score && { color: trustColor(score.trust_score) }]}>{score?.trust_score ?? '-'}</Text>
                  <Text style={styles.dtStatLbl}>{t('userProfile.trust')}</Text>
                </View>
                <View style={styles.dtStat}>
                  <Text style={styles.dtStatVal}>{score?.client_count ?? 0}</Text>
                  <Text style={styles.dtStatLbl}>{t('userProfile.clients_lbl')}</Text>
                </View>
              </View>

              {!isMe && (status === 'approved' ? (
                <TouchableOpacity style={styles.dtPrimary} onPress={() => router.push({ pathname: '/appointments' as any, params: { book: user.id } })}>
                  <Ionicons name="calendar" size={18} color="#fff" />
                  <Text style={styles.dmText}>{t('userProfile.book')}</Text>
                </TouchableOpacity>
              ) : status ? (
                <View style={styles.dtStatus}><Text style={styles.dtStatusText}>{t(`dietitianCare.st_${status}`)}</Text></View>
              ) : (
                <TouchableOpacity style={[styles.dtPrimary, requesting && { opacity: 0.5 }]} onPress={requestDietitian} disabled={requesting}>
                  <Ionicons name="person-add" size={18} color="#fff" />
                  <Text style={styles.dmText}>{t('userProfile.become_client')}</Text>
                </TouchableOpacity>
              ))}

              <Text style={styles.dtReviewsTitle}>{t('userProfile.reviews_title')}</Text>
              {reviews.length === 0 ? (
                <Text style={styles.muted}>{t('userProfile.no_reviews_yet')}</Text>
              ) : (
                reviews.map((r) => (
                  <View key={r.id} style={styles.review}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.reviewName}>{names[r.client_id] || t('userProfile.anonymous')}</Text>
                      <StarRating value={r.rating} size={12} />
                    </View>
                    {!!r.comment && <Text style={styles.reviewText}>{r.comment}</Text>}
                  </View>
                ))
              )}
            </View>
          )}

          {!isMe && (
            <TouchableOpacity style={[styles.dmBtn, opening && { opacity: 0.6 }]} onPress={openChat} disabled={opening}>
              <Ionicons name="paper-plane" size={18} color="#fff" />
              <Text style={styles.dmText}>{t('userProfile.message')}</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF7F2' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { color: '#6B7468', fontSize: 15 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: '#1F2A24', fontSize: 17, fontWeight: '700' },
  content: { alignItems: 'center', padding: 24, gap: 8 },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#E5F1EA', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  avatarText: { color: '#1F5C42', fontSize: 40, fontWeight: '700' },
  name: { color: '#1F2A24', fontSize: 24, fontWeight: '700' },
  handle: { color: '#6B7468', fontSize: 14 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#10b98118', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, marginTop: 4 },
  badgeText: { color: '#2E7D5B', fontSize: 12, fontWeight: '700' },
  dtBox: { alignSelf: 'stretch', marginTop: 20 },
  dtStats: { flexDirection: 'row', gap: 10 },
  dtStat: { flex: 1, alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 12, borderWidth: 1, borderColor: '#E6E0D6' },
  dtStatVal: { color: '#1F2A24', fontSize: 22, fontWeight: '700' },
  dtStatLbl: { color: '#6B7468', fontSize: 11, fontWeight: '700', marginTop: 4 },
  dtPrimary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#2E7D5B', borderRadius: 14, paddingVertical: 14, marginTop: 14 },
  dtStatus: { backgroundColor: '#f59e0b22', borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 14 },
  dtStatusText: { color: '#8A5A00', fontWeight: '600' },
  dtReviewsTitle: { color: '#6B7468', fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 10 },
  review: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#E6E0D6' },
  reviewName: { color: '#1F2A24', fontSize: 13, fontWeight: '800' },
  reviewText: { color: '#6B7468', fontSize: 13, marginTop: 6, lineHeight: 18 },
  specialty: { color: '#6B7468', fontSize: 14, marginTop: 4 },
  bio: { color: '#3F4A43', fontSize: 15, textAlign: 'center', marginTop: 8, lineHeight: 22 },
  statsRow: { flexDirection: 'row', gap: 12, marginTop: 20, alignSelf: 'stretch' },
  stat: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#E6E0D6' },
  statVal: { color: '#1F2A24', fontSize: 26, fontWeight: '700' },
  statLbl: { color: '#6B7468', fontSize: 12, fontWeight: '600' },
  dmBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#2E7D5B', borderRadius: 16, paddingVertical: 14, alignSelf: 'stretch', marginTop: 20 },
  dmText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
