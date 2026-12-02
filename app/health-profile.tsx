import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { useTranslation } from '../lib/i18n/i18n';
import { hasHealthConsent, recordHealthConsent } from '../lib/consent';
import { theme } from '../lib/theme';

const GOALS = ['lose', 'maintain', 'gain', 'health'] as const;
const SEXES = ['female', 'male', 'other'] as const;

const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export default function HealthProfile() {
  const { profile } = useAuth();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [height, setHeight] = useState('');
  const [target, setTarget] = useState('');
  const [goal, setGoal] = useState<string | null>(null);
  const [sex, setSex] = useState<string | null>(null);
  const [birth, setBirth] = useState('');
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');

  useEffect(() => {
    if (!profile) return;
    (async () => {
      const { data } = await supabase.from('client_health_profiles').select('*').eq('user_id', profile.id).maybeSingle();
      if (data) {
        setHeight(data.height_cm != null ? String(data.height_cm) : '');
        setTarget(data.target_weight_kg != null ? String(data.target_weight_kg) : '');
        setGoal(data.goal || null);
        setSex(data.sex || null);
        setBirth(data.birth_year != null ? String(data.birth_year) : '');
        setAllergies(data.allergies || '');
        setConditions(data.conditions || '');
      }
      setLoading(false);
    })();
  }, [profile?.id]);

  const save = async () => {
    if (!profile) return;
    const h = height.trim() ? num(height) : null;
    const tw = target.trim() ? num(target) : null;
    const by = birth.trim() ? parseInt(birth, 10) : null;
    if ((h != null && (h < 50 || h > 260)) || (tw != null && (tw < 20 || tw > 400)) || (by != null && (by < 1900 || by > 2100))) {
      Alert.alert(t('common.error'), t('care.hp_invalid'));
      return;
    }
    setSaving(true);
    // Sharing with an approved dietitian requires the health-data consent; make sure it exists.
    if (!(await hasHealthConsent(profile.id))) await recordHealthConsent(profile.id);
    const { error } = await supabase.from('client_health_profiles').upsert({
      user_id: profile.id,
      height_cm: h,
      target_weight_kg: tw,
      goal,
      sex,
      birth_year: by,
      allergies: allergies.trim() || null,
      conditions: conditions.trim() || null,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (error) {
      Alert.alert(t('common.error'), error.message);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(t('care.hp_saved'));
  };

  const chip = (label: string, active: boolean, onPress: () => void) => (
    <TouchableOpacity key={label} activeOpacity={0.7} onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.title}>{t('care.hp_title')}</Text>
      </View>
      {loading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 16 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.sub}>{t('care.hp_sub')}</Text>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('care.hp_height')}</Text>
              <TextInput style={styles.input} value={height} onChangeText={setHeight} keyboardType="decimal-pad" placeholder="170" placeholderTextColor={theme.textFaint} maxLength={5} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('care.hp_target')}</Text>
              <TextInput style={styles.input} value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="65" placeholderTextColor={theme.textFaint} maxLength={5} />
            </View>
          </View>

          <View>
            <Text style={styles.label}>{t('care.hp_goal')}</Text>
            <View style={styles.chips}>{GOALS.map((g) => chip(t(`care.goal_${g}`), goal === g, () => setGoal(goal === g ? null : g)))}</View>
          </View>

          <View>
            <Text style={styles.label}>{t('care.hp_sex')}</Text>
            <View style={styles.chips}>{SEXES.map((x) => chip(t(`care.sex_${x}`), sex === x, () => setSex(sex === x ? null : x)))}</View>
          </View>

          <View>
            <Text style={styles.label}>{t('care.hp_birth')}</Text>
            <TextInput style={[styles.input, { width: 120 }]} value={birth} onChangeText={setBirth} keyboardType="number-pad" placeholder="1995" placeholderTextColor={theme.textFaint} maxLength={4} />
          </View>

          <View>
            <Text style={styles.label}>{t('care.hp_allergies')}</Text>
            <TextInput style={[styles.input, styles.multi]} value={allergies} onChangeText={setAllergies} multiline maxLength={300} placeholderTextColor={theme.textFaint} />
          </View>

          <View>
            <Text style={styles.label}>{t('care.hp_conditions')}</Text>
            <TextInput style={[styles.input, styles.multi]} value={conditions} onChangeText={setConditions} multiline maxLength={500} placeholderTextColor={theme.textFaint} />
          </View>

          <View style={styles.notice}>
            <Ionicons name="shield-checkmark-outline" size={20} color={theme.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeTitle}>{t('care.share_title')}</Text>
              <Text style={styles.noticeBody}>{t('care.share_body')}</Text>
            </View>
          </View>

          <TouchableOpacity activeOpacity={0.8} style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
            <Text style={styles.saveText}>{t('care.hp_save')}</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: theme.text, fontSize: 22, fontWeight: '700' },
  sub: { color: theme.textMuted, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 12 },
  label: { color: theme.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: theme.text, fontSize: 16 },
  multi: { minHeight: 70, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
  chipActive: { backgroundColor: theme.primaryTint, borderColor: theme.primary },
  chipText: { color: theme.textMuted, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: theme.primaryDark },
  notice: { flexDirection: 'row', gap: 12, backgroundColor: theme.primaryTint, borderRadius: 14, padding: 14 },
  noticeTitle: { color: theme.primaryDark, fontSize: 14, fontWeight: '700', marginBottom: 2 },
  noticeBody: { color: theme.text, fontSize: 13, lineHeight: 19 },
  saveBtn: { backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  saveText: { color: theme.onPrimary, fontSize: 16, fontWeight: '700' },
});
