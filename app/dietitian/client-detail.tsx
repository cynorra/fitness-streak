import { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO, subDays } from 'date-fns';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useTranslation } from '../../lib/i18n/i18n';
import { getDateLocale } from '../../lib/i18n/dateUtils';
import { displayWorkoutType } from '../../lib/workoutTypes';
import { theme } from '../../lib/theme';

type Health = { height_cm: number | null; target_weight_kg: number | null; goal: string | null; sex: string | null; birth_year: number | null; allergies: string | null; conditions: string | null };
type Meas = { id: string; date: string; weight_kg: number | null };
type Wk = { id: string; workout_type: string; duration_minutes: number; logged_at: string };
type Nut = { log_date: string; calories: number | null };

export default function ClientDetail() {
  const { clientId, name } = useLocalSearchParams<{ clientId: string; name?: string }>();
  const { t, locale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dateLocale = getDateLocale(locale);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [weights, setWeights] = useState<Meas[]>([]);
  const [workouts, setWorkouts] = useState<Wk[]>([]);
  const [nutrition, setNutrition] = useState<Nut[]>([]);

  const load = useCallback(async () => {
    if (!clientId) return;
    const since14 = subDays(new Date(), 14).toISOString();
    const since7 = format(subDays(new Date(), 6), 'yyyy-MM-dd');
    // Row-level security only returns these rows for a dietitian with an approved relationship.
    const [h, m, w, n] = await Promise.all([
      supabase.from('client_health_profiles').select('height_cm,target_weight_kg,goal,sex,birth_year,allergies,conditions').eq('user_id', clientId).maybeSingle(),
      supabase.from('body_measurements').select('id,date,weight_kg').eq('user_id', clientId).not('weight_kg', 'is', null).order('date', { ascending: false }).limit(12),
      supabase.from('workouts').select('id,workout_type,duration_minutes,logged_at').eq('user_id', clientId).gte('logged_at', since14).order('logged_at', { ascending: false }).limit(30),
      supabase.from('daily_nutrition_logs').select('log_date,calories').eq('user_id', clientId).gte('log_date', since7),
    ]);
    setHealth((h.data as Health) || null);
    setWeights((m.data as Meas[]) || []);
    setWorkouts((w.data as Wk[]) || []);
    setNutrition((n.data as Nut[]) || []);
    setLoading(false);
  }, [clientId]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const latest = weights[0]?.weight_kg ?? null;
  const first = weights.length > 1 ? weights[weights.length - 1].weight_kg : null;
  const change = latest != null && first != null ? latest - first : null;
  const bmi = latest != null && health?.height_cm ? latest / Math.pow(health.height_cm / 100, 2) : null;
  const age = health?.birth_year ? new Date().getFullYear() - health.birth_year : null;

  // calories per day for the last 7 days (sum of all entries of that day)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(new Date(), 6 - i);
    const key = format(d, 'yyyy-MM-dd');
    const kcal = nutrition.filter((x) => x.log_date === key).reduce((s, x) => s + (x.calories || 0), 0);
    return { d, key, kcal };
  });
  const maxKcal = Math.max(1, ...days.map((x) => x.kcal));
  const anyKcal = days.some((x) => x.kcal > 0);

  const stat = (label: string, value: string) => (
    <View style={styles.stat}>
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{name || t('care.cd_title')}</Text>
          <Text style={styles.subtitle}>{t('care.cd_title')}</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 20 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        >
          {/* Body */}
          <View>
            <Text style={styles.section}>{t('care.cd_body')}</Text>
            <View style={styles.card}>
              <View style={styles.statsRow}>
                {stat(t('care.cd_height'), health?.height_cm ? `${health.height_cm} cm` : '–')}
                {stat(t('care.cd_weight'), latest != null ? `${latest} kg` : '–')}
                {stat(t('care.cd_bmi'), bmi != null ? bmi.toFixed(1) : '–')}
              </View>
              <View style={styles.statsRow}>
                {stat(t('care.cd_target'), health?.target_weight_kg ? `${health.target_weight_kg} kg` : '–')}
                {stat(t('care.cd_change'), change != null ? `${change > 0 ? '+' : ''}${change.toFixed(1)} kg` : '–')}
                {stat(t('care.cd_age'), age != null ? String(age) : '–')}
              </View>
              {!health && <Text style={styles.muted}>{t('care.cd_no_profile')}</Text>}
              {!!health?.goal && <Text style={styles.line}>{t(`care.goal_${health.goal}`)}</Text>}
              {!!health?.allergies && <Text style={styles.line}><Text style={styles.bold}>{t('care.cd_allergies')}: </Text>{health.allergies}</Text>}
              {!!health?.conditions && <Text style={styles.line}><Text style={styles.bold}>{t('care.cd_conditions')}: </Text>{health.conditions}</Text>}
            </View>
          </View>

          {/* Weight history */}
          <View>
            <Text style={styles.section}>{t('care.cd_weights')}</Text>
            <View style={styles.listCard}>
              {weights.length === 0 ? (
                <Text style={[styles.muted, { padding: 16 }]}>{t('care.cd_no_weight')}</Text>
              ) : (
                weights.slice(0, 6).map((m, i) => (
                  <View key={m.id} style={[styles.row, i > 0 && styles.divider]}>
                    <Text style={styles.rowTitle}>{format(parseISO(m.date), 'd MMM yyyy', { locale: dateLocale })}</Text>
                    <Text style={styles.rowVal}>{m.weight_kg} kg</Text>
                  </View>
                ))
              )}
            </View>
          </View>

          {/* Calories */}
          <View>
            <View style={styles.sectionHead}>
              <Text style={[styles.section, { marginBottom: 0 }]}>{t('care.cd_nutrition')}</Text>
              <TouchableOpacity onPress={() => router.push({ pathname: '/dietitian/client-meals' as any, params: { clientId, name: name || '' } })}>
                <Text style={styles.link}>{t('care.cd_open_meals')}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.card}>
              {!anyKcal ? (
                <Text style={styles.muted}>{t('care.cd_no_nutrition')}</Text>
              ) : (
                <View style={styles.bars}>
                  {days.map((x) => (
                    <View key={x.key} style={styles.barCol}>
                      <Text style={styles.barVal}>{x.kcal > 0 ? x.kcal : ''}</Text>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { height: `${Math.max(x.kcal > 0 ? 6 : 0, (x.kcal / maxKcal) * 100)}%` }]} />
                      </View>
                      <Text style={styles.barLbl}>{format(x.d, 'EEEEE', { locale: dateLocale })}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>

          {/* Workouts */}
          <View>
            <Text style={styles.section}>{t('care.cd_workouts')}</Text>
            <View style={styles.listCard}>
              {workouts.length === 0 ? (
                <Text style={[styles.muted, { padding: 16 }]}>{t('care.cd_no_workouts')}</Text>
              ) : (
                workouts.slice(0, 10).map((w, i) => (
                  <View key={w.id} style={[styles.row, i > 0 && styles.divider]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{displayWorkoutType(w.workout_type, t)}</Text>
                      <Text style={styles.rowSub}>{format(parseISO(w.logged_at), 'd MMM, HH:mm', { locale: dateLocale })}</Text>
                    </View>
                    <Text style={styles.rowVal}>{w.duration_minutes} {t('care.min')}</Text>
                  </View>
                ))
              )}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: theme.text, fontSize: 20, fontWeight: '700' },
  subtitle: { color: theme.textMuted, fontSize: 13 },
  section: { color: theme.textMuted, fontSize: 13, fontWeight: '700', marginBottom: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  link: { color: theme.primary, fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 12 },
  listCard: { backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: theme.surfaceAlt, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  statVal: { color: theme.text, fontSize: 17, fontWeight: '700' },
  statLbl: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  line: { color: theme.text, fontSize: 14, lineHeight: 20 },
  bold: { fontWeight: '700' },
  muted: { color: theme.textMuted, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
  rowTitle: { color: theme.text, fontSize: 15, fontWeight: '600', flex: 1 },
  rowSub: { color: theme.textMuted, fontSize: 12.5, marginTop: 1 },
  rowVal: { color: theme.textMuted, fontSize: 14, fontWeight: '600' },
  bars: { flexDirection: 'row', gap: 6, height: 130 },
  barCol: { flex: 1, alignItems: 'center' },
  barVal: { color: theme.textMuted, fontSize: 10, height: 14 },
  barTrack: { flex: 1, width: '70%', justifyContent: 'flex-end', backgroundColor: theme.surfaceAlt, borderRadius: 8, overflow: 'hidden' },
  barFill: { backgroundColor: theme.primary, borderRadius: 8 },
  barLbl: { color: theme.textFaint, fontSize: 12, marginTop: 4, textTransform: 'uppercase' },
});
