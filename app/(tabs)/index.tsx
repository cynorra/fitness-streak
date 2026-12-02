import { ScrollView, StyleSheet, Text, TouchableOpacity, View, RefreshControl } from 'react-native';
import { useAuth } from '../../lib/auth';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase, Workout } from '../../lib/supabase';
import { format, parseISO, subDays } from 'date-fns';
import { useTranslation } from '../../lib/i18n/i18n';
import { getDateLocale } from '../../lib/i18n/dateUtils';
import { displayWorkoutType } from '../../lib/workoutTypes';
import AdMobBanner from '../../components/AdMobBanner';
import FeaturedDietitians from '../../components/FeaturedDietitians';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../lib/theme';

export default function StreakHome() {
  const { profile, refreshProfile } = useAuth();
  const { t, locale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [weekWorkouts, setWeekWorkouts] = useState<Workout[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const dateLocale = getDateLocale(locale);

  const loadWeek = useCallback(async () => {
    if (!profile) return;
    const since = subDays(new Date(), 7).toISOString();
    const { data, error } = await supabase
      .from('workouts')
      .select('*')
      .eq('user_id', profile.id)
      .gte('logged_at', since)
      .order('logged_at', { ascending: false });
    if (!error) setWeekWorkouts((data as Workout[]) || []);
  }, [profile]);

  useEffect(() => { loadWeek(); }, [loadWeek]);

  // Dietitian overview: pending requests, approved clients, upcoming appointments.
  const [dtStats, setDtStats] = useState<{ pending: number; clients: number; appts: number } | null>(null);
  const loadDietitianStats = useCallback(async () => {
    if (!profile || profile.role !== 'dietitian') return;
    const [reqs, appts] = await Promise.all([
      supabase.from('dietitian_clients').select('status').eq('dietitian_id', profile.id),
      supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('dietitian_id', profile.id)
        .in('status', ['pending', 'confirmed'])
        .gte('appointment_time', new Date().toISOString()),
    ]);
    const rows = (reqs.data || []) as { status: string }[];
    setDtStats({
      pending: rows.filter((x) => x.status === 'pending').length,
      clients: rows.filter((x) => x.status === 'approved').length,
      appts: appts.count || 0,
    });
  }, [profile?.id, profile?.role]);
  useEffect(() => { loadDietitianStats(); }, [loadDietitianStats]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshProfile(), loadWeek(), loadDietitianStats()]);
    setRefreshing(false);
  };

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(new Date(), 6 - i);
    const dateStr = format(date, 'yyyy-MM-dd');
    const hasWorkout = weekWorkouts.some(w => w.logical_date === dateStr);
    return { date, dateStr, hasWorkout };
  });

  const streak = profile?.current_streak ?? 0;
  const greeting = streak === 0
    ? t('dashboard.streak_start')
    : streak < 7
    ? t('dashboard.streak_continue')
    : streak < 30
    ? t('dashboard.streak_serious')
    : t('dashboard.streak_legend');

  const hour = new Date().getHours();
  const salutation = hour < 12 ? t('home.good_morning') : hour < 18 ? t('home.good_afternoon') : t('home.good_evening');
  const firstName = (profile?.display_name || profile?.username || '').split(' ')[0];
  const initial = (firstName[0] || '?').toUpperCase();
  const isDietitian = profile?.role === 'dietitian';
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const go = (path: string) => {
    Haptics.selectionAsync();
    router.push(path as any);
  };

  const exploreRows: { icon: keyof typeof Ionicons.glyphMap; title: string; sub?: string; path: string }[] = [
    { icon: 'timer-outline', title: t('home.fasting'), sub: t('home.fasting_sub'), path: '/fasting' },
    { icon: 'stats-chart-outline', title: t('home.analytics'), sub: t('home.analytics_sub'), path: '/analytics' },
    { icon: 'trophy-outline', title: t('home.leaderboard'), path: '/leaderboard' },
    { icon: 'flag-outline', title: t('home.challenges'), path: '/challenges' },
    { icon: 'bulb-outline', title: t('learn.link'), path: '/learn' },
    { icon: 'book-outline', title: t('home.blog'), sub: t('home.blog_sub'), path: '/blog' },
    { icon: 'location-outline', title: t('home.gps'), sub: t('home.gps_sub'), path: '/tracker' },
    { icon: 'barbell-outline', title: t('home.gyms'), sub: t('home.gyms_sub'), path: '/gyms' },
  ];

  const toolRows: { icon: keyof typeof Ionicons.glyphMap; title: string; sub?: string; path: string }[] = [
    { icon: 'people-outline', title: t('home.tool_clients'), sub: t('home.tool_clients_sub'), path: '/dietitian/clients' },
    { icon: 'calendar-outline', title: t('home.tool_appts'), path: '/appointments' },
    { icon: 'time-outline', title: t('home.tool_avail'), path: '/dietitian/availability' },
    { icon: 'document-text-outline', title: t('home.tool_templates'), path: '/dietitian/templates' },
    { icon: 'chatbubble-ellipses-outline', title: t('home.tool_messages'), path: '/messages' },
  ];

  const renderRows = (rows: typeof exploreRows) => (
    <View style={styles.listCard}>
      {rows.map((r, i) => (
        <TouchableOpacity
          key={r.path}
          activeOpacity={0.6}
          onPress={() => go(r.path)}
          style={[styles.row, i > 0 && styles.rowDivider]}
        >
          <View style={styles.rowIcon}>
            <Ionicons name={r.icon} size={19} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{r.title}</Text>
            {!!r.sub && <Text style={styles.rowSub}>{r.sub}</Text>}
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
        </TouchableOpacity>
      ))}
    </View>
  );

  const streakCard = (
    <View style={styles.card}>
      <View style={styles.streakTop}>
        <View style={styles.flameWrap}>
          <Ionicons name="flame" size={22} color={streak > 0 ? theme.accent : theme.textFaint} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.streakTitle}>
            {streak > 0 ? t('home.streak_days', { n: streak }) : greeting}
          </Text>
          {streak > 0 && (
            <Text style={styles.streakSub}>
              {(() => { const n = Math.max(profile?.longest_streak ?? 0, streak); return n === 1 ? t('home.streak_best_one') : t('home.streak_best', { n }); })()}
            </Text>
          )}
        </View>
      </View>
      <View style={styles.weekStrip}>
        {last7Days.map(({ date, dateStr, hasWorkout }) => {
          const isToday = dateStr === todayStr;
          return (
            <View key={dateStr} style={styles.dayCol}>
              <Text style={[styles.dayLabel, isToday && { color: theme.text }]}>
                {format(date, 'EEEEE', { locale: dateLocale })}
              </Text>
              <View style={[styles.dayDot, hasWorkout && styles.dayDotActive, isToday && !hasWorkout && styles.dayDotToday]}>
                {hasWorkout ? (
                  <Ionicons name="checkmark" size={16} color={theme.onPrimary} />
                ) : (
                  <Text style={[styles.dayNum, isToday && { color: theme.text }]}>{format(date, 'd')}</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );

  const quickLog = (
    <View>
      <Text style={styles.sectionLabel}>{t('home.today')}</Text>
      <View style={styles.quickRow}>
        {([
          ['restaurant-outline', t('home.log_meal'), '/nutrition/log'],
          ['barbell-outline', t('home.log_workout'), '/log'],
          ['water-outline', t('home.log_water'), '/water'],
        ] as const).map(([icon, label, path]) => (
          <TouchableOpacity key={path} activeOpacity={0.7} style={styles.quickTile} onPress={() => go(path)}>
            <Ionicons name={icon} size={24} color={theme.primary} />
            <Text style={styles.quickLabel}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 48, gap: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={[styles.header, styles.pad]}>
          <TouchableOpacity activeOpacity={0.8} onPress={() => go('/(tabs)/profile')} style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.hello} numberOfLines={1}>{salutation}, {firstName}</Text>
            <Text style={styles.date}>{format(new Date(), 'EEEE, d MMMM', { locale: dateLocale })}</Text>
          </View>
          <TouchableOpacity style={styles.iconBtn} onPress={() => go('/(tabs)/notifications')}>
            <Ionicons name="notifications-outline" size={21} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => go('/messages')}>
            <Ionicons name="chatbubble-ellipses-outline" size={21} color={theme.text} />
          </TouchableOpacity>
        </View>

        {isDietitian ? (
          <>
            {/* Dietitian overview */}
            {dtStats && (
              <View style={styles.pad}>
                <TouchableOpacity activeOpacity={0.8} style={styles.card} onPress={() => go('/dietitian/clients')}>
                  <View style={styles.dtHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dtTitle}>{t('home.dt_title')}</Text>
                      <Text style={styles.dtSub}>
                        {dtStats.pending > 0 ? t('home.dt_pending', { n: dtStats.pending }) : t('home.dt_none')}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
                  </View>
                  <View style={styles.dtRow}>
                    <View style={styles.dtCell}>
                      <Text style={[styles.dtValue, dtStats.pending > 0 && { color: theme.accent }]}>{dtStats.pending}</Text>
                      <Text style={styles.dtLabel}>{t('home.dt_requests')}</Text>
                    </View>
                    <View style={styles.dtCell}>
                      <Text style={styles.dtValue}>{dtStats.clients}</Text>
                      <Text style={styles.dtLabel}>{t('home.dt_clients')}</Text>
                    </View>
                    <View style={styles.dtCell}>
                      <Text style={styles.dtValue}>{dtStats.appts}</Text>
                      <Text style={styles.dtLabel}>{t('home.dt_appts')}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>
            )}
            <View style={styles.pad}>
              <Text style={styles.sectionLabel}>{t('home.your_tools')}</Text>
              {renderRows(toolRows)}
            </View>
            <View style={styles.pad}>{streakCard}</View>
            <View style={styles.pad}>{quickLog}</View>
          </>
        ) : (
          <>
            <View style={styles.pad}>{streakCard}</View>
            <View style={styles.pad}>{quickLog}</View>
            {profile && <FeaturedDietitians userId={profile.id} />}
          </>
        )}

        {/* Recent workouts */}
        {weekWorkouts.length > 0 && (
          <View style={styles.pad}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { marginBottom: 0 }]}>{t('dashboard.recent_workouts')}</Text>
              <TouchableOpacity onPress={() => go('/history')}>
                <Text style={styles.seeAllText}>{t('dashboard.see_all')}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.listCard}>
              {weekWorkouts.slice(0, 4).map((w, i) => (
                <View key={w.id} style={[styles.row, i > 0 && styles.rowDivider]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{displayWorkoutType(w.workout_type, t)}</Text>
                    <Text style={styles.rowSub}>{format(parseISO(w.logged_at), 'd MMM, HH:mm', { locale: dateLocale })}</Text>
                  </View>
                  <Text style={styles.duration}>
                    {w.duration_minutes} {t('common.minutes_abbr')}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {!isDietitian && (
          <View style={styles.pad}>
            <Text style={styles.sectionLabel}>{t('home.explore')}</Text>
            {renderRows(exploreRows)}
          </View>
        )}

        <View style={styles.pad}>
          <AdMobBanner />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  container: { flex: 1 },
  pad: { paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: theme.onPrimary, fontSize: 18, fontWeight: '700' },
  hello: { color: theme.text, fontSize: 18, fontWeight: '700' },
  date: { color: theme.textMuted, fontSize: 13, marginTop: 1, textTransform: 'capitalize' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border },

  card: { backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 18 },
  streakTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flameWrap: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FBEBD7', alignItems: 'center', justifyContent: 'center' },
  streakTitle: { color: theme.text, fontSize: 20, fontWeight: '700' },
  streakSub: { color: theme.textMuted, fontSize: 13, marginTop: 2 },
  weekStrip: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18 },
  dayCol: { alignItems: 'center', flex: 1, gap: 6 },
  dayLabel: { color: theme.textFaint, fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  dayDot: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  dayDotActive: { backgroundColor: theme.primary },
  dayDotToday: { backgroundColor: theme.surface, borderWidth: 1.5, borderColor: theme.primary },
  dayNum: { color: theme.textMuted, fontSize: 13, fontWeight: '600' },

  sectionLabel: { color: theme.textMuted, fontSize: 13, fontWeight: '700', marginBottom: 10 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  seeAllText: { color: theme.primary, fontSize: 13, fontWeight: '600' },

  quickRow: { flexDirection: 'row', gap: 10 },
  quickTile: { flex: 1, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, paddingVertical: 16, alignItems: 'center', gap: 8 },
  quickLabel: { color: theme.text, fontSize: 13, fontWeight: '600' },

  listCard: { backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 16 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.primaryTint, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: theme.text, fontSize: 15, fontWeight: '600' },
  rowSub: { color: theme.textMuted, fontSize: 12.5, marginTop: 1 },
  duration: { color: theme.textMuted, fontSize: 14, fontWeight: '600' },

  dtHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dtTitle: { color: theme.text, fontSize: 17, fontWeight: '700' },
  dtSub: { color: theme.textMuted, fontSize: 13, marginTop: 2 },
  dtRow: { flexDirection: 'row', marginTop: 14, gap: 8 },
  dtCell: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, backgroundColor: theme.surfaceAlt },
  dtValue: { color: theme.text, fontSize: 24, fontWeight: '700' },
  dtLabel: { color: theme.textMuted, fontSize: 12, fontWeight: '600', marginTop: 2 },
});
