import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenContainer from '../../components/ScreenContainer';
import { ArrowLeftIcon, ChevronRightIcon, PillIcon } from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import {
  createPatientAllergy,
  getPatientAllergies,
  type AllergySeverity,
  type PatientAllergy,
} from '../../services/medicalRecordService';
import { getApiErrorMessage } from '../../services/apiClient';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

const ALLERGY_SEVERITIES: { value: AllergySeverity; label: string }[] = [
  { value: 'MILD', label: 'Nhẹ' },
  { value: 'MODERATE', label: 'Trung bình' },
  { value: 'SEVERE', label: 'Nặng' },
];

type AllergyHistoryScreenProps = {
  onPressBack?: () => void;
};

function ShieldHero() {
  return (
    <Svg width={132} height={116} viewBox="0 0 132 116" fill="none">
      <Path
        d="M62 6L102 20V52C102 76 86 94 62 106C38 94 22 76 22 52V20L62 6Z"
        fill="#4A9BEA"
      />
      <Path
        d="M62 6L102 20V52C102 76 86 94 62 106V6Z"
        fill="#2F7FD6"
      />
      <Path
        d="M56 34H68V47H81V59H68V72H56V59H43V47H56V34Z"
        fill="#FFFFFF"
      />
      <Path
        d="M104 62L124 98H84L104 62Z"
        fill="#FBBF24"
        stroke="#FBBF24"
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Path d="M104 74V86" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" />
      <Path d="M104 92.5H104.01" stroke="#FFFFFF" strokeWidth={4.5} strokeLinecap="round" />
    </Svg>
  );
}

function ShieldSmallIcon({ size = 26, color = COLORS.PRIMARY_LIGHT }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3l7 3v5c0 4.6-2.9 8-7 10-4.1-2-7-5.4-7-10V6l7-3z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M12 8.5v4" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      <Path d="M12 15.6h.01" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

const DRUG_PATTERN = /paracetamol|thuốc|penicillin|amoxicillin|aspirin|ibuprofen|cillin|mycin|cef|vaccine|kháng sinh/i;
const SEAFOOD_PATTERN = /hải sản|tôm|cua|cá|sò|mực|ghẹ|seafood|shrimp|crab|fish/i;

function formatDeclaredDate(allergy: PatientAllergy): string | undefined {
  const source = allergy as unknown as Record<string, unknown>;
  for (const key of ['createdAt', 'declaredAt', 'recordedAt', 'created_at', 'date']) {
    const value = source[key];
    if (typeof value !== 'string' || !value) continue;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return value;
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      return `${dd}/${mm}/${parsed.getFullYear()}`;
    }
  }
  return undefined;
}

function displayName(name: string): string {
  return /^dị ứng/i.test(name.trim()) ? name.trim() : `Dị ứng ${name.trim()}`;
}

function severityLabel(value?: AllergySeverity | null): string {
  return ALLERGY_SEVERITIES.find((item) => item.value === value)?.label ?? 'Chưa cập nhật';
}

function AllergyAvatar({ name }: { name: string }) {
  if (SEAFOOD_PATTERN.test(name)) {
    return (
      <View style={[styles.itemIcon, styles.itemIconWarm]}>
        <Text style={styles.itemEmoji}>🦐</Text>
      </View>
    );
  }
  return (
    <View style={styles.itemIcon}>
      {DRUG_PATTERN.test(name) ? (
        <PillIcon size={28} color={COLORS.PRIMARY_LIGHT} />
      ) : (
        <ShieldSmallIcon size={28} />
      )}
    </View>
  );
}

export default function AllergyHistoryScreen({ onPressBack }: AllergyHistoryScreenProps) {
  const [allergies, setAllergies] = useState<PatientAllergy[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const [isFormVisible, setIsFormVisible] = useState(false);
  const [allergyName, setAllergyName] = useState('');
  const [allergySeverity, setAllergySeverity] = useState<AllergySeverity>('MILD');
  const [allergyReaction, setAllergyReaction] = useState('');
  const [allergyDescription, setAllergyDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [detail, setDetail] = useState<PatientAllergy | null>(null);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);
    getPatientAllergies(controller.signal)
      .then((data) => {
        if (isActive) setAllergies(data);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setAllergies([]);
          setLoadError(getApiErrorMessage(error, 'Không thể tải tiền sử dị ứng.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [retryKey]);

  const resetForm = () => {
    setAllergyName('');
    setAllergySeverity('MILD');
    setAllergyReaction('');
    setAllergyDescription('');
    setSaveError(null);
  };

  const closeForm = () => {
    if (isSaving) return;
    setIsFormVisible(false);
    resetForm();
  };

  const saveAllergy = async () => {
    const name = allergyName.trim();
    if (!name || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await createPatientAllergy({
        name,
        severity: allergySeverity,
        reaction: allergyReaction.trim() || undefined,
        description: allergyDescription.trim() || undefined,
      });
      setIsFormVisible(false);
      resetForm();
      setRetryKey((key) => key + 1);
    } catch (error: unknown) {
      setSaveError(getApiErrorMessage(error, 'Không thể lưu khai báo dị ứng.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <LinearGradient colors={[COLORS.BACKGROUND_TOP, COLORS.BACKGROUND]} locations={[0, 0.45]} style={styles.flex}>
      <View pointerEvents="none" style={styles.waveWrap}>
        <View style={styles.waveA} />
        <View style={styles.waveB} />
      </View>
      <ScreenContainer>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} hitSlop={10} onPress={onPressBack}>
            <ArrowLeftIcon size={26} color={COLORS.PRIMARY_LIGHT} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Tiền sử dị ứng</Text>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <ShieldHero />
            <Text style={styles.heroTitle}>Tiền sử dị ứng của bạn</Text>
            <Text style={styles.heroSubtitle}>Thông tin giúp bác sĩ chăm sóc bạn tốt hơn</Text>
            <TouchableOpacity
              style={styles.addButton}
              activeOpacity={0.85}
              onPress={() => {
                setSaveError(null);
                setIsFormVisible(true);
              }}
            >
              <LinearGradient
                colors={[COLORS.PRIMARY_LIGHT, COLORS.PRIMARY]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={styles.addButtonPlus}>+</Text>
              <Text style={styles.addButtonText}>Thêm khai báo</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>Lịch sử khai báo</Text>

          {isLoading ? (
            <View style={styles.stateBlock}>
              <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
            </View>
          ) : loadError ? (
            <View style={styles.stateBlock}>
              <Text style={styles.stateText}>{loadError}</Text>
              <TouchableOpacity onPress={() => setRetryKey((key) => key + 1)}>
                <Text style={styles.retryText}>Thử lại</Text>
              </TouchableOpacity>
            </View>
          ) : allergies.length === 0 ? (
            <View style={styles.itemCard}>
              <Text style={[styles.stateText, styles.flex]}>Chưa có thông tin dị ứng trong hồ sơ.</Text>
            </View>
          ) : (
            allergies.map((allergy) => {
              const declaredDate = formatDeclaredDate(allergy);
              return (
                <TouchableOpacity
                  key={allergy.id}
                  style={styles.itemCard}
                  activeOpacity={0.85}
                  onPress={() => setDetail(allergy)}
                >
                  <AllergyAvatar name={allergy.name} />
                  <View style={styles.itemText}>
                    <Text style={styles.itemName} numberOfLines={2}>{displayName(allergy.name)}</Text>
                    <Text style={styles.itemDate}>
                      {declaredDate
                        ? `Ngày khai báo: ${declaredDate}`
                        : allergy.status === 'CONFIRMED'
                          ? 'Đã xác nhận'
                          : 'Chờ xác nhận'}
                    </Text>
                  </View>
                  <ChevronRightIcon size={22} color={COLORS.PRIMARY_LIGHT} />
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </ScreenContainer>

      <Modal visible={isFormVisible} transparent animationType="fade" onRequestClose={closeForm}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeForm} />
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Khai báo dị ứng mới</Text>
              <Text style={styles.modalDescription}>
                Thông tin khai báo sẽ được lưu vào sổ khám bệnh để bác sĩ đối chiếu và xác nhận.
              </Text>

              <Text style={styles.fieldLabel}>Tên tác nhân dị ứng</Text>
              <TextInput
                style={styles.input}
                value={allergyName}
                onChangeText={setAllergyName}
                placeholder="Ví dụ: Penicillin, hải sản, phấn hoa"
                placeholderTextColor={COLORS.TEXT_MUTED}
                maxLength={255}
                returnKeyType="next"
              />

              <Text style={styles.fieldLabel}>Mức độ</Text>
              <View style={styles.severityOptions}>
                {ALLERGY_SEVERITIES.map((option) => {
                  const isSelected = allergySeverity === option.value;
                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[styles.severityOption, isSelected && styles.severityOptionSelected]}
                      activeOpacity={0.85}
                      onPress={() => setAllergySeverity(option.value)}
                    >
                      <Text style={[styles.severityOptionText, isSelected && styles.severityOptionTextSelected]}>
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Phản ứng gặp phải</Text>
              <TextInput
                style={styles.input}
                value={allergyReaction}
                onChangeText={setAllergyReaction}
                placeholder="Ví dụ: Nổi mề đay, sưng môi, khó thở"
                placeholderTextColor={COLORS.TEXT_MUTED}
                returnKeyType="next"
              />

              <Text style={styles.fieldLabel}>Ghi chú thêm</Text>
              <TextInput
                style={[styles.input, styles.textarea]}
                value={allergyDescription}
                onChangeText={setAllergyDescription}
                placeholder="Thông tin bổ sung nếu có"
                placeholderTextColor={COLORS.TEXT_MUTED}
                multiline
                textAlignVertical="top"
              />
              {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  activeOpacity={0.85}
                  disabled={isSaving}
                  onPress={closeForm}
                >
                  <Text style={styles.cancelButtonText}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveButton, (!allergyName.trim() || isSaving) && styles.saveButtonDisabled]}
                  activeOpacity={0.85}
                  disabled={!allergyName.trim() || isSaving}
                  onPress={() => { void saveAllergy(); }}
                >
                  <Text style={styles.saveButtonText}>{isSaving ? 'Đang lưu...' : 'Lưu khai báo'}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={detail !== null} transparent animationType="fade" onRequestClose={() => setDetail(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setDetail(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>{detail ? displayName(detail.name) : ''}</Text>
            <Text style={styles.detailStatus}>
              {detail?.status === 'CONFIRMED' ? 'Đã xác nhận' : 'Chờ bác sĩ xác nhận'}
            </Text>
            <View style={styles.detailBox}>
              <Text style={styles.detailLabel}>Mức độ</Text>
              <Text style={styles.detailValue}>{severityLabel(detail?.severity)}</Text>
            </View>
            {detail?.reaction ? (
              <View style={styles.detailBox}>
                <Text style={styles.detailLabel}>Phản ứng gặp phải</Text>
                <Text style={styles.detailValue}>{detail.reaction}</Text>
              </View>
            ) : null}
            {detail?.description ? (
              <View style={styles.detailBox}>
                <Text style={styles.detailLabel}>Ghi chú</Text>
                <Text style={styles.detailValue}>{detail.description}</Text>
              </View>
            ) : null}
            <TouchableOpacity style={styles.detailClose} activeOpacity={0.85} onPress={() => setDetail(null)}>
              <Text style={styles.saveButtonText}>Đóng</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </LinearGradient>
  );
}

const CARD_BORDER = '#E1ECF8';

const styles = StyleSheet.create({
  flex: { flex: 1 },
  waveWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 100, overflow: 'hidden' },
  waveA: { position: 'absolute', left: -70, bottom: -70, width: 340, height: 150, borderRadius: 170, backgroundColor: 'rgba(190,215,245,0.35)' },
  waveB: { position: 'absolute', right: -90, bottom: -80, width: 360, height: 160, borderRadius: 180, backgroundColor: 'rgba(170,205,240,0.30)' },

  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  backButton: { position: 'absolute', left: 12, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: FONTS.BOLD, fontSize: 18, color: COLORS.PRIMARY_LIGHT },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },

  heroCard: {
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 22,
    paddingHorizontal: 18,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.09,
    shadowRadius: 14,
    elevation: 3,
  },
  heroTitle: { marginTop: 8, fontFamily: FONTS.BOLD, fontSize: 19, color: COLORS.PRIMARY },
  heroSubtitle: { marginTop: 5, textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 14, color: COLORS.TEXT_MUTED },
  addButton: {
    height: 52,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 18,
    marginHorizontal: 8,
    overflow: 'hidden',
    borderRadius: 9999,
  },
  addButtonPlus: { fontFamily: FONTS.REGULAR, fontSize: 26, lineHeight: 28, color: COLORS.SURFACE },
  addButtonText: { fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.SURFACE },

  sectionTitle: { marginTop: 24, marginBottom: 12, marginLeft: 2, fontFamily: FONTS.BOLD, fontSize: 19, color: COLORS.PRIMARY },
  stateBlock: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  stateText: { textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 13, color: COLORS.TEXT_MUTED },
  retryText: { fontFamily: FONTS.BOLD, fontSize: 13, color: COLORS.PRIMARY_LIGHT },

  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    marginBottom: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
  itemIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29, backgroundColor: '#E3EFFC' },
  itemIconWarm: { backgroundColor: '#FFF1E8' },
  itemEmoji: { fontSize: 28 },
  itemText: { flex: 1 },
  itemName: { fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.PRIMARY },
  itemDate: { marginTop: 4, fontFamily: FONTS.REGULAR, fontSize: 14, color: COLORS.TEXT_MUTED },

  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(12, 39, 61, 0.48)' },
  modalCard: { width: '100%', maxWidth: 480, maxHeight: '90%', padding: 20, borderRadius: 24, backgroundColor: COLORS.SURFACE },
  modalTitle: { fontFamily: FONTS.BOLD, fontSize: 19, color: COLORS.TEXT },
  modalDescription: { marginTop: 5, marginBottom: 6, fontFamily: FONTS.REGULAR, fontSize: 12, lineHeight: 18, color: COLORS.TEXT_MUTED },
  fieldLabel: { marginTop: 14, marginBottom: 7, fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.TEXT },
  input: {
    minHeight: 46,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#DCE6F0',
    borderRadius: 13,
    backgroundColor: '#F7F9FC',
    fontFamily: FONTS.REGULAR,
    fontSize: 13,
    color: COLORS.TEXT,
  },
  textarea: { minHeight: 92, paddingTop: 12 },
  severityOptions: { flexDirection: 'row', gap: 8 },
  severityOption: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DCE6F0',
    borderRadius: 13,
    backgroundColor: '#F7F9FC',
  },
  severityOptionSelected: { borderColor: COLORS.PRIMARY, backgroundColor: '#E6F1FC' },
  severityOptionText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.TEXT },
  severityOptionTextSelected: { color: COLORS.PRIMARY },
  saveError: { marginTop: 10, fontFamily: FONTS.REGULAR, fontSize: 12, color: '#B42318' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20 },
  cancelButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 13, backgroundColor: '#F0F4F8' },
  cancelButtonText: { fontFamily: FONTS.BOLD, fontSize: 12, color: COLORS.TEXT },
  saveButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 13, backgroundColor: COLORS.PRIMARY },
  saveButtonDisabled: { backgroundColor: '#B8C6D4' },
  saveButtonText: { fontFamily: FONTS.BOLD, fontSize: 12, color: COLORS.SURFACE },

  detailStatus: { marginTop: 4, marginBottom: 8, fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.PRIMARY_LIGHT },
  detailBox: { marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: '#EEF5FD' },
  detailLabel: { fontFamily: FONTS.REGULAR, fontSize: 11, color: COLORS.TEXT_MUTED },
  detailValue: { marginTop: 3, fontFamily: FONTS.SEMI_BOLD, fontSize: 14, lineHeight: 20, color: COLORS.TEXT },
  detailClose: { height: 46, alignItems: 'center', justifyContent: 'center', marginTop: 18, borderRadius: 9999, backgroundColor: COLORS.PRIMARY },
});