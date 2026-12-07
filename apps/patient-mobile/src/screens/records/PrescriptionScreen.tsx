import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ArrowLeftIcon,
  CalendarIcon,
  ChevronRightIcon,
  CloseIcon,
  InfoIcon,
  PillIcon,
  SPECIALTY_ICONS,
  SunIcon,
  SunsetIcon,
} from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import { getVisits, type PrescriptionItem, type Visit } from '../../services/healthRecordService';
import { getApiErrorMessage } from '../../services/apiClient';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

type PrescriptionScreenProps = {
  onPressBack?: () => void;
};

type ScheduleSlot = 'Sáng' | 'Trưa' | 'Chiều' | 'Tối' | 'Theo chỉ định';
type PrescriptionStatus = 'ONGOING' | 'COMPLETED';

const MEAL_SLOTS: ScheduleSlot[] = ['Sáng', 'Trưa', 'Chiều', 'Tối'];

function getScheduleSlots(medicine: PrescriptionItem): ScheduleSlot[] {
  const normalized = `${medicine.frequency} ${medicine.instructions}`.toLocaleLowerCase('vi');
  const slots = MEAL_SLOTS.filter((slot) => {
    if (slot === 'Sáng') return /sáng|morning|breakfast/.test(normalized);
    if (slot === 'Trưa') return /trưa|noon|lunch/.test(normalized);
    if (slot === 'Chiều') return /chiều|afternoon/.test(normalized);
    return /tối|đêm|evening|night|dinner/.test(normalized);
  });
  return slots.length > 0 ? slots : ['Theo chỉ định'];
}

function getPrescriptionStatus(visit: Visit): PrescriptionStatus {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(visit.date);
  if (!match) return 'ONGOING';

  const [, dayText, monthText, yearText] = match;
  const prescribedAt = new Date(Number(yearText), Number(monthText) - 1, Number(dayText));
  if (
    Number.isNaN(prescribedAt.getTime()) ||
    prescribedAt.getDate() !== Number(dayText) ||
    prescribedAt.getMonth() !== Number(monthText) - 1
  ) {
    return 'ONGOING';
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const hasOngoingMedicine = visit.prescription.some((medicine) => {
    if (medicine.days <= 0) return true;
    const treatmentEndsAt = new Date(prescribedAt);
    treatmentEndsAt.setDate(treatmentEndsAt.getDate() + medicine.days);
    return today < treatmentEndsAt;
  });
  return hasOngoingMedicine ? 'ONGOING' : 'COMPLETED';
}

function groupByScheduleSlot(
  medicines: PrescriptionItem[],
): Array<[ScheduleSlot, PrescriptionItem[]]> {
  const slots: Partial<Record<ScheduleSlot, PrescriptionItem[]>> = {};
  for (const medicine of medicines) {
    for (const slot of getScheduleSlots(medicine)) {
      slots[slot] = [...(slots[slot] ?? []), medicine];
    }
  }
  return (['Sáng', 'Trưa', 'Chiều', 'Tối', 'Theo chỉ định'] as ScheduleSlot[])
    .filter((slot) => (slots[slot]?.length ?? 0) > 0)
    .map((slot) => [slot, slots[slot] ?? []]);
}

export default function PrescriptionScreen({ onPressBack }: PrescriptionScreenProps) {
  const insets = useSafeAreaInsets();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedMedicine, setSelectedMedicine] = useState<PrescriptionItem | null>(null);

  useEffect(() => {
    let isActive = true;
    setIsLoading(true);
    setErrorMessage(null);
    getVisits()
      .then((data) => {
        if (isActive) setVisits(data);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setVisits([]);
          setErrorMessage(getApiErrorMessage(error, 'Không thể tải đơn thuốc.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => { isActive = false; };
  }, [retryKey]);

  const visitsWithPrescriptions = visits.filter((visit) => visit.prescription.length > 0);
  const StethoscopeIcon = SPECIALTY_ICONS.STETHOSCOPE;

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
          <Text style={styles.headerTitle} numberOfLines={1}>
            Đơn thuốc & Lịch uống
          </Text>
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {isLoading ? (
            <View style={styles.stateBlock}>
              <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
            </View>
          ) : errorMessage ? (
            <View style={styles.stateBlock}>
              <Text style={styles.stateText}>{errorMessage}</Text>
              <TouchableOpacity onPress={() => setRetryKey((key) => key + 1)}>
                <Text style={styles.retryText}>Thử lại</Text>
              </TouchableOpacity>
            </View>
          ) : visitsWithPrescriptions.length === 0 ? (
            <Text style={styles.stateText}>Chưa có đơn thuốc.</Text>
          ) : (
            visitsWithPrescriptions.map((visit) => {
              const status = getPrescriptionStatus(visit);
              return (
                <View
                  key={visit.id}
                  style={styles.visitCard}
                  accessibilityLabel={`Đơn thuốc ${status === 'ONGOING' ? 'đang uống' : 'đã xong'}`}
                >
                  <View style={styles.visitHeader}>
                    <StethoscopeIcon size={32} color={COLORS.PRIMARY_LIGHT} />
                    <View style={styles.visitHeaderText}>
                      <Text style={styles.groupDate}>Lần khám: {visit.date}</Text>
                      <Text style={styles.groupSpecialty} numberOfLines={1}>
                        {visit.department}
                      </Text>
                    </View>
                    <ChevronRightIcon size={22} color={COLORS.PRIMARY_LIGHT} />
                  </View>
                  {visit.prescription.map((medicine) => {
                    const details = [
                      medicine.dose ? medicine.dose : '',
                      medicine.route ? `Đường dùng: ${medicine.route}` : '',
                      medicine.frequency ? medicine.frequency : '',
                    ]
                      .filter(Boolean)
                      .join(', ');
                    return (
                      <View key={medicine.id} style={styles.medicineCard}>
                        <View style={styles.medicineRow}>
                          <View style={styles.medicineIcon}>
                            <PillIcon size={28} color={COLORS.PRIMARY_LIGHT} />
                          </View>
                          <View style={styles.medicineDetails}>
                            <Text style={styles.medicineName} numberOfLines={2}>
                              {medicine.name}{medicine.strength ? ` ${medicine.strength}` : ''}
                            </Text>
                            <Text style={styles.medicineDose} numberOfLines={2}>
                              {details || (medicine.days > 0 ? `${medicine.days} ngày` : 'Liều dùng theo chỉ định')}
                            </Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          style={styles.scheduleButton}
                          activeOpacity={0.85}
                          onPress={() => setSelectedMedicine(medicine)}
                        >
                          <CalendarIcon size={18} color={COLORS.PRIMARY} />
                          <Text style={styles.scheduleButtonText}>Xem lịch uống</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              );
            })
          )}
        </ScrollView>
      </ScreenContainer>

      <Modal
        visible={selectedMedicine !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedMedicine(null)}
      >
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedMedicine(null)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleRow}>
                <View style={styles.sheetTitleIcon}>
                  <CalendarIcon size={20} color={COLORS.PRIMARY_LIGHT} />
                </View>
                <Text style={styles.sheetTitle}>Lịch uống hôm nay</Text>
              </View>
              <TouchableOpacity hitSlop={10} onPress={() => setSelectedMedicine(null)}>
                <CloseIcon size={24} color={COLORS.PRIMARY_LIGHT} />
              </TouchableOpacity>
            </View>
            {selectedMedicine ? (
              <>
                <View style={styles.selectedMedicine}>
                  <View style={styles.selectedMedicineIcon}>
                    <PillIcon size={24} color={COLORS.PRIMARY_LIGHT} />
                  </View>
                  <Text style={styles.selectedMedicineName}>
                    {selectedMedicine.name}
                    {selectedMedicine.strength ? ` ${selectedMedicine.strength}` : ''}
                  </Text>
                </View>
                <View style={styles.scheduleList}>
                  {groupByScheduleSlot([selectedMedicine]).map(([slot]) => {
                    const ScheduleIcon = slot === 'Chiều' || slot === 'Tối' ? SunsetIcon : SunIcon;
                    return (
                      <View key={slot} style={styles.scheduleRow}>
                        <View style={styles.scheduleTimeIcon}>
                          <ScheduleIcon size={24} color="#F59E0B" />
                        </View>
                        <Text style={styles.scheduleTime}>{slot}</Text>
                        <Text style={styles.scheduleAmount}>
                          {selectedMedicine.dose || 'Theo chỉ định'}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <View style={styles.instructionNote}>
                  <InfoIcon size={22} color={COLORS.PRIMARY_LIGHT} />
                  <Text style={styles.instructionText}>
                    {selectedMedicine.instructions || 'Chưa có ghi chú sử dụng.'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.closeSheetButton}
                  activeOpacity={0.85}
                  onPress={() => setSelectedMedicine(null)}
                >
                  <LinearGradient
                    colors={[COLORS.PRIMARY_LIGHT, COLORS.PRIMARY]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <Text style={styles.closeSheetText}>Đóng</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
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
  headerTitle: { marginHorizontal: 44, fontFamily: FONTS.BOLD, fontSize: 18, color: COLORS.PRIMARY_LIGHT },
  content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 40 },
  stateBlock: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  stateText: { textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 13, color: COLORS.TEXT_MUTED },
  retryText: { fontFamily: FONTS.BOLD, fontSize: 13, color: COLORS.PRIMARY_LIGHT },

  visitCard: {
    marginBottom: 14,
    padding: 10,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  visitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: '#EEF5FD',
  },
  visitHeaderText: { flex: 1 },
  groupDate: { fontFamily: FONTS.BOLD, fontSize: 16, color: COLORS.PRIMARY },
  groupSpecialty: { marginTop: 3, fontFamily: FONTS.REGULAR, fontSize: 14, color: COLORS.TEXT_MUTED },

  medicineCard: { paddingHorizontal: 8, paddingTop: 14, paddingBottom: 4 },
  medicineRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  medicineIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29, backgroundColor: '#E3EFFC' },
  medicineDetails: { flex: 1 },
  medicineName: { fontFamily: FONTS.BOLD, fontSize: 17, lineHeight: 22, color: COLORS.PRIMARY },
  medicineDose: { marginTop: 3, fontFamily: FONTS.REGULAR, fontSize: 14, lineHeight: 19, color: COLORS.TEXT_MUTED },
  scheduleButton: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 12,
    marginLeft: 70,
    borderRadius: 9999,
    borderWidth: 1.5,
    borderColor: '#7DB6EC',
    backgroundColor: '#F6FAFF',
  },
  scheduleButtonText: { fontFamily: FONTS.BOLD, fontSize: 14, color: COLORS.PRIMARY },

  modalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12, 39, 61, 0.42)' },
  sheet: {
    maxHeight: '86%',
    paddingTop: 18,
    paddingHorizontal: 16,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: COLORS.SURFACE,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sheetTitleIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E6F1FC' },
  sheetTitle: { fontFamily: FONTS.BOLD, fontSize: 19, color: COLORS.PRIMARY },
  selectedMedicine: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, paddingHorizontal: 6 },
  selectedMedicineIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: '#E3EFFC' },
  selectedMedicineName: { flex: 1, fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.PRIMARY },
  scheduleList: { marginTop: 14, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 18, backgroundColor: '#F1F6FC' },
  scheduleRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 14 },
  scheduleTimeIcon: { width: 30, alignItems: 'center' },
  scheduleTime: { width: 90, fontFamily: FONTS.BOLD, fontSize: 16, color: COLORS.PRIMARY },
  scheduleAmount: { flex: 1, fontFamily: FONTS.REGULAR, fontSize: 15, color: COLORS.TEXT_MUTED },
  instructionNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#F1F6FC',
  },
  instructionText: { flex: 1, fontFamily: FONTS.REGULAR, fontSize: 15, lineHeight: 21, color: COLORS.TEXT_MUTED },
  closeSheetButton: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    overflow: 'hidden',
    borderRadius: 9999,
  },
  closeSheetText: { fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.SURFACE },
});