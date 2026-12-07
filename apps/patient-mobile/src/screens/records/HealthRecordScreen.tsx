import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ArrowLeftIcon,
  CalendarIcon,
  ChevronRightIcon,
  PillIcon,
} from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import {
  getHealthRecordOverview,
  getConsultationDetail,
  type HealthRecordOverview,
  type LatestVisit,
  type RecordCategory,
  type ConsultationDetail,
} from '../../services/healthRecordService';
import { getProfiles, type Profile } from '../../services/profileService';
import { getApiErrorMessage } from '../../services/apiClient';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

/** Icon khiên cảnh báo cho tab "Tiền sử dị ứng". */
function ShieldAlertIcon({ size = 24, color = COLORS.PRIMARY }: { size?: number; color?: string }) {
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

const showComingSoon = () => Alert.alert('Thông báo', 'Chức năng đang được phát triển');

type HealthTab = 'PRESCRIPTIONS' | 'VISIT_HISTORY';

type HealthRecordScreenProps = {
  onPressBack?: () => void;
  onPressCategory?: (category: RecordCategory) => void;
  /** Mở màn "Tiền sử dị ứng" (AllergyHistoryScreen). */
  onPressAllergies?: () => void;
  /** Tuỳ chọn: bấm vào thẻ hồ sơ. */
  onPressProfile?: () => void;
};

function readField(profile: Profile | undefined, keys: string[]): string | undefined {
  if (!profile) return undefined;
  const source = profile as unknown as Record<string, unknown>;
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

function formatGender(raw?: string): string | undefined {
  if (!raw) return undefined;
  const value = raw.toLocaleLowerCase('vi');
  if (value === 'male' || value === 'nam') return 'Nam';
  if (value === 'female' || value === 'nữ' || value === 'nu') return 'Nữ';
  return 'Khác';
}

function calculateAge(raw?: string): number | undefined {
  if (!raw) return undefined;
  let birth: Date | undefined;
  const vn = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (vn) birth = new Date(Number(vn[3]), Number(vn[2]) - 1, Number(vn[1]));
  else {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) birth = parsed;
  }
  if (!birth) return undefined;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (
    now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())
  ) {
    age -= 1;
  }
  return age >= 0 ? age : undefined;
}

function getPrescriptionStatus(visit: LatestVisit): 'ONGOING' | 'COMPLETED' {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(visit.date);
  if (!match) return 'ONGOING';
  const prescribedAt = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  if (Number.isNaN(prescribedAt.getTime())) return 'ONGOING';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const hasOngoing = visit.prescription.some((medicine) => {
    if (!medicine.days || medicine.days <= 0) return true;
    const endsAt = new Date(prescribedAt);
    endsAt.setDate(endsAt.getDate() + medicine.days);
    return today < endsAt;
  });
  return hasOngoing ? 'ONGOING' : 'COMPLETED';
}

export default function HealthRecordScreen({
  onPressBack,
  onPressCategory,
  onPressAllergies,
  onPressProfile,
}: HealthRecordScreenProps) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [isLoadingProfiles, setIsLoadingProfiles] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const [overview, setOverview] = useState<HealthRecordOverview | null>(null);
  const [isLoadingOverview, setIsLoadingOverview] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedVisit, setSelectedVisit] = useState<LatestVisit | null>(null);
  const [visitSummary, setVisitSummary] = useState<ConsultationDetail | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<HealthTab>('PRESCRIPTIONS');

  useEffect(() => {
    let isActive = true;
    setIsLoadingProfiles(true);
    setProfileLoadError(null);
    getProfiles()
      .then((data) => {
        if (!isActive) return;
        setProfiles(data);
        const defaultProfile = data.find((item) => item.isSelf) ?? data[0];
        setActiveProfileId(defaultProfile ? defaultProfile.id : null);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setProfiles([]);
          setProfileLoadError(getApiErrorMessage(error, 'Không thể tải hồ sơ bệnh nhân.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoadingProfiles(false);
      });
    return () => {
      isActive = false;
    };
  }, [retryKey]);

  useEffect(() => {
    if (!activeProfileId) {
      setOverview(null);
      setIsLoadingOverview(false);
      return undefined;
    }
    let isActive = true;
    setIsLoadingOverview(true);
    setLoadError(null);
    getHealthRecordOverview()
      .then((data) => {
        if (isActive) setOverview(data);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setOverview(null);
          setLoadError(getApiErrorMessage(error, 'Không thể tải hồ sơ sức khỏe.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoadingOverview(false);
      });
    return () => {
      isActive = false;
    };
  }, [activeProfileId, retryKey]);

  const activeProfile = profiles.find((item) => item.id === activeProfileId);

  const handlePressCategory = (category: RecordCategory) => {
    setActiveTab(category.id === 'VISIT_HISTORY' ? 'VISIT_HISTORY' : 'PRESCRIPTIONS');
    if (onPressCategory) onPressCategory(category);
    else showComingSoon();
  };

  const handlePressAllergies = () => {
    if (onPressAllergies) onPressAllergies();
    else showComingSoon();
  };

  const openVisitSummary = async (visit: LatestVisit) => {
    setSelectedVisit(visit);
    setVisitSummary(null);
    setSummaryError(null);
    setIsLoadingSummary(true);
    try {
      setVisitSummary(await getConsultationDetail(visit.id));
    } catch (error: unknown) {
      setSummaryError(getApiErrorMessage(error, 'Không thể tải tóm tắt lần khám.'));
    } finally {
      setIsLoadingSummary(false);
    }
  };

  const closeVisitSummary = () => {
    setSelectedVisit(null);
    setVisitSummary(null);
    setSummaryError(null);
  };

  const renderProfileCard = () => {
    const name = readField(activeProfile, ['fullName', 'name', 'full_name']) ?? 'Hồ sơ của tôi';
    const gender = formatGender(readField(activeProfile, ['gender', 'sex']));
    const age = calculateAge(readField(activeProfile, ['dateOfBirth', 'dob', 'birthDate', 'birthday']));
    const subtitle = [gender, age !== undefined ? `${age} tuổi` : undefined].filter(Boolean).join(' • ');
    return (
      <TouchableOpacity
        style={styles.profileCard}
        activeOpacity={onPressProfile ? 0.85 : 1}
        disabled={!onPressProfile}
        onPress={onPressProfile}
      >
        <View style={styles.avatar}>
          <View style={styles.avatarHead} />
          <View style={styles.avatarBody} />
        </View>
        <View style={styles.profileText}>
          <Text style={styles.profileName} numberOfLines={1}>{name}</Text>
          {subtitle ? <Text style={styles.profileMeta}>{subtitle}</Text> : null}
        </View>
        <ChevronRightIcon size={24} color={COLORS.PRIMARY_LIGHT} />
      </TouchableOpacity>
    );
  };

  const renderTabs = () => {
    const prescriptionCategory = overview?.categories.find((c) => c.id === 'PRESCRIPTIONS');
    const visitCategory = overview?.categories.find((c) => c.id === 'VISIT_HISTORY');
    const isRx = activeTab === 'PRESCRIPTIONS';
    const isVisit = activeTab === 'VISIT_HISTORY';

    return (
      <View style={styles.tabs}>
        <TouchableOpacity
          style={styles.tab}
          activeOpacity={0.85}
          disabled={!prescriptionCategory}
          onPress={() => {
            if (prescriptionCategory) handlePressCategory(prescriptionCategory);
          }}
        >
          {isRx ? (
            <LinearGradient
              colors={[COLORS.PRIMARY_LIGHT, COLORS.PRIMARY]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <PillIcon size={24} color={isRx ? COLORS.SURFACE : COLORS.PRIMARY} />
          <Text style={[styles.tabText, isRx && styles.tabTextActive]} numberOfLines={1}>Đơn thuốc</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tab}
          activeOpacity={0.85}
          disabled={!visitCategory}
          onPress={() => {
            if (visitCategory) handlePressCategory(visitCategory);
          }}
        >
          {isVisit ? (
            <LinearGradient
              colors={[COLORS.PRIMARY_LIGHT, COLORS.PRIMARY]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <CalendarIcon size={24} color={isVisit ? COLORS.SURFACE : COLORS.PRIMARY} />
          <Text style={[styles.tabText, isVisit && styles.tabTextActive]} numberOfLines={1}>Lịch sử khám</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tab} activeOpacity={0.85} onPress={handlePressAllergies}>
          <ShieldAlertIcon size={24} color={COLORS.PRIMARY} />
          <Text style={styles.tabText} numberOfLines={1}>Tiền sử dị ứng</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderLatestPrescription = () => {
    const visit = overview?.latestVisit;
    const medicine = visit?.prescription[0];
    const prescriptionCategory = overview?.categories.find((c) => c.id === 'PRESCRIPTIONS');

    return (
      <View>
        <Text style={styles.blockTitle}>Đơn thuốc gần nhất</Text>
        <View style={styles.card}>
          {visit && medicine ? (
            <>
              <TouchableOpacity
                style={styles.cardHeader}
                activeOpacity={0.8}
                onPress={() => { void openVisitSummary(visit); }}
              >
                <View style={styles.dateTile}>
                  <CalendarIcon size={20} color={COLORS.PRIMARY} />
                </View>
                <Text style={styles.cardDate}>{visit.date}</Text>
                {getPrescriptionStatus(visit) === 'ONGOING' ? (
                  <View style={styles.chipOngoing}>
                    <Text style={styles.chipOngoingText}>Đang dùng</Text>
                  </View>
                ) : (
                  <View style={styles.chipDone}>
                    <Text style={styles.chipDoneText}>Đã xong</Text>
                  </View>
                )}
              </TouchableOpacity>

              <View style={styles.medicineRow}>
                <View style={styles.medicineIcon}>
                  <PillIcon size={24} color={COLORS.PRIMARY_LIGHT} />
                </View>
                <View style={styles.medicineDetails}>
                  <Text style={styles.medicineName} numberOfLines={2}>
                    {`${medicine.name}${medicine.strength ? ` ${medicine.strength}` : ''}`}
                  </Text>
                  <Text style={styles.medicineDose} numberOfLines={2}>
                    {[medicine.dose, medicine.frequency].filter(Boolean).join(', ') ||
                      'Liều dùng theo chỉ định'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.scheduleButton}
                activeOpacity={0.85}
                disabled={!prescriptionCategory}
                onPress={() => {
                  if (prescriptionCategory) handlePressCategory(prescriptionCategory);
                }}
              >
                <CalendarIcon size={20} color={COLORS.PRIMARY} />
                <Text style={styles.scheduleButtonText}>Xem lịch uống</Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={styles.emptyText}>Chưa có đơn thuốc nào.</Text>
          )}
        </View>
      </View>
    );
  };

  const renderLatestVisit = () => {
    const visit = overview?.latestVisit;
    return (
      <View>
        <Text style={styles.blockTitle}>Lần khám gần nhất</Text>
        <View style={styles.card}>
          {visit ? (
            <>
              <TouchableOpacity
                style={styles.cardHeader}
                activeOpacity={0.8}
                onPress={() => { void openVisitSummary(visit); }}
              >
                <View style={styles.dateTile}>
                  <CalendarIcon size={20} color={COLORS.PRIMARY} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardDate}>{visit.date}</Text>
                  <Text style={styles.cardSubtitle} numberOfLines={1}>{visit.department}</Text>
                </View>
                <ChevronRightIcon size={22} color={COLORS.PRIMARY_LIGHT} />
              </TouchableOpacity>
              <View style={styles.divider} />
              <Text style={styles.caption}>Chẩn đoán</Text>
              <Text style={styles.diagnosisText} numberOfLines={3}>{visit.diagnosis}</Text>
            </>
          ) : (
            <Text style={styles.emptyText}>Chưa có lần khám nào.</Text>
          )}
        </View>
      </View>
    );
  };

  const renderTabContent = () => {
    if (isLoadingOverview) {
      return (
        <View style={styles.stateBlock}>
          <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
        </View>
      );
    }
    if (loadError) {
      return (
        <View style={styles.stateBlock}>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryButton} activeOpacity={0.85} onPress={() => setRetryKey((k) => k + 1)}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return activeTab === 'VISIT_HISTORY' ? renderLatestVisit() : renderLatestPrescription();
  };

  const renderBody = () => {
    if (isLoadingProfiles) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
        </View>
      );
    }
    if (profileLoadError) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>{profileLoadError}</Text>
          <TouchableOpacity style={styles.retryButton} activeOpacity={0.85} onPress={() => setRetryKey((k) => k + 1)}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!activeProfile) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>Chưa có hồ sơ khám bệnh. Vui lòng tạo hồ sơ ở mục Đặt khám.</Text>
        </View>
      );
    }
    return (
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {renderProfileCard()}
        {renderTabs()}
        {renderTabContent()}
      </ScrollView>
    );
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
          <Text style={styles.headerTitle}>Hồ sơ sức khỏe</Text>
        </View>
        {renderBody()}
      </ScreenContainer>

      <Modal visible={selectedVisit !== null} transparent animationType="fade" onRequestClose={closeVisitSummary}>
        <Pressable style={styles.summaryBackdrop} onPress={closeVisitSummary}>
          <Pressable style={styles.summaryCard} onPress={() => {}}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryTitle}>Tóm tắt lần khám</Text>
              <TouchableOpacity hitSlop={10} onPress={closeVisitSummary}>
                <Text style={styles.summaryClose}>Đóng</Text>
              </TouchableOpacity>
            </View>
            {isLoadingSummary ? (
              <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
            ) : summaryError ? (
              <View style={styles.summaryState}>
                <Text style={styles.emptyText}>{summaryError}</Text>
                {selectedVisit ? (
                  <TouchableOpacity onPress={() => { void openVisitSummary(selectedVisit); }}>
                    <Text style={styles.linkText}>Thử lại</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.caption}>{selectedVisit?.date} · {selectedVisit?.appointmentCode}</Text>
                <Text style={styles.summaryDoctor}>{selectedVisit?.doctorName}</Text>
                <Text style={styles.caption}>{selectedVisit?.department}</Text>
                <View style={styles.diagnosisBox}>
                  <Text style={styles.caption}>Chẩn đoán</Text>
                  <Text style={styles.diagnosisValue} numberOfLines={2}>{selectedVisit?.diagnosis}</Text>
                </View>
                {visitSummary?.clinicalNotes?.trim() ? (
                  <View style={styles.summaryNotes}>
                    <Text style={styles.caption}>Ghi chú khám</Text>
                    <Text style={styles.summaryNotesText}>{visitSummary.clinicalNotes.trim()}</Text>
                  </View>
                ) : null}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </LinearGradient>
  );
}

const TILE_BG = '#E6F1FC';
const CARD_BORDER = '#E1ECF8';

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  stateBlock: { alignItems: 'center', gap: 12, paddingVertical: 32 },

  waveWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 100, overflow: 'hidden' },
  waveA: { position: 'absolute', left: -70, bottom: -70, width: 340, height: 150, borderRadius: 170, backgroundColor: 'rgba(190,215,245,0.35)' },
  waveB: { position: 'absolute', right: -90, bottom: -80, width: 360, height: 160, borderRadius: 180, backgroundColor: 'rgba(170,205,240,0.30)' },

  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  backButton: { position: 'absolute', left: 12, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: FONTS.BOLD, fontSize: 18, color: COLORS.PRIMARY_LIGHT },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },

  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 14,
    marginBottom: 16,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: 'rgba(255,255,255,0.95)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 3,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: '#DCEAFA',
  },
  avatarHead: { width: 30, height: 30, borderRadius: 15, marginBottom: 4, backgroundColor: '#2F86E8' },
  avatarBody: { width: 54, height: 30, marginBottom: -8, borderTopLeftRadius: 27, borderTopRightRadius: 27, backgroundColor: '#2F86E8' },
  profileText: { flex: 1 },
  profileName: { fontFamily: FONTS.BOLD, fontSize: 20, color: COLORS.PRIMARY },
  profileMeta: { marginTop: 5, fontFamily: FONTS.REGULAR, fontSize: 14, color: COLORS.TEXT_MUTED },

  tabs: { flexDirection: 'row', gap: 8, marginBottom: 22 },
  tab: {
    flex: 1,
    height: 74,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 4,
    overflow: 'hidden',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  tabText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.PRIMARY },
  tabTextActive: { color: COLORS.SURFACE },

  blockTitle: { marginBottom: 10, marginLeft: 2, fontFamily: FONTS.BOLD, fontSize: 18, color: COLORS.PRIMARY_LIGHT },
  card: {
    padding: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: 'rgba(255,255,255,0.95)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dateTile: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: TILE_BG },
  cardDate: { flex: 1, fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.PRIMARY },
  cardSubtitle: { marginTop: 2, fontFamily: FONTS.REGULAR, fontSize: 12, color: COLORS.TEXT_MUTED },
  chipOngoing: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 9999, backgroundColor: '#DDF7E6' },
  chipOngoingText: { fontFamily: FONTS.BOLD, fontSize: 13, color: '#15803D' },
  chipDone: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 9999, backgroundColor: '#EEF2F6' },
  chipDoneText: { fontFamily: FONTS.BOLD, fontSize: 13, color: '#64748B' },
  divider: { height: 1, marginVertical: 12, backgroundColor: '#EAF0F6' },

  medicineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingHorizontal: 4 },
  medicineIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: '#E3EFFC' },
  medicineDetails: { flex: 1 },
  medicineName: { fontFamily: FONTS.BOLD, fontSize: 16, lineHeight: 21, color: COLORS.PRIMARY },
  medicineDose: { marginTop: 3, fontFamily: FONTS.REGULAR, fontSize: 14, lineHeight: 19, color: COLORS.TEXT_MUTED },
  scheduleButton: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 14,
    marginHorizontal: 10,
    borderRadius: 9999,
    borderWidth: 1.5,
    borderColor: '#7DB6EC',
    backgroundColor: '#F6FAFF',
  },
  scheduleButtonText: { fontFamily: FONTS.BOLD, fontSize: 15, color: COLORS.PRIMARY },

  caption: { fontFamily: FONTS.REGULAR, fontSize: 11, color: COLORS.TEXT_MUTED },
  diagnosisText: { marginTop: 4, fontFamily: FONTS.SEMI_BOLD, fontSize: 14, lineHeight: 20, color: COLORS.TEXT },
  emptyText: { textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 13, color: COLORS.TEXT_MUTED },
  linkText: { fontFamily: FONTS.BOLD, fontSize: 13, color: COLORS.PRIMARY_LIGHT },
  retryButton: { marginTop: 12, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: COLORS.PRIMARY },
  retryButtonText: { fontFamily: FONTS.BOLD, fontSize: 13, color: COLORS.SURFACE },

  summaryBackdrop: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, backgroundColor: 'rgba(12, 39, 61, 0.48)' },
  summaryCard: { maxHeight: '75%', padding: 18, borderRadius: 22, backgroundColor: COLORS.SURFACE, gap: 12 },
  summaryState: { alignItems: 'center', gap: 12, paddingVertical: 16 },
  summaryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryTitle: { fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.PRIMARY },
  summaryClose: { fontFamily: FONTS.BOLD, fontSize: 12, color: COLORS.PRIMARY_LIGHT },
  summaryDoctor: { marginTop: 8, fontFamily: FONTS.BOLD, fontSize: 15, color: COLORS.TEXT },
  diagnosisBox: { marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: '#EAF4FD' },
  diagnosisValue: { fontFamily: FONTS.BOLD, fontSize: 12, color: COLORS.PRIMARY },
  summaryNotes: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#EAF4FD' },
  summaryNotesText: { marginTop: 5, fontFamily: FONTS.REGULAR, fontSize: 13, lineHeight: 19, color: COLORS.TEXT },
});