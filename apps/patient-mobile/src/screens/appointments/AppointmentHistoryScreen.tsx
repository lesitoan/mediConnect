import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClockIcon,
  HelpCircleIcon,
  HistoryIcon,
  MapPinIcon,
  QrCodeIcon,
  SearchIcon,
  SlidersIcon,
  StethoscopeIcon,
  XCircleIcon,
} from '../../components/icons';
import { COLORS, FONTS } from '../../constants/theme';
import { getApiErrorMessage } from '../../services/apiClient';
import { getAppointments, type Appointment, type AppointmentStatus } from '../../services/appointmentService';

const Text = (props: TextProps) => <RNText allowFontScaling={false} {...props} />;

const PRIMARY = '#005B8D';
const DARK_TEXT = '#0F2942';
const MUTED_TEXT = '#64748B';
const DANGER_TEXT = '#D92D20';

type TabKey = 'upcoming' | 'history';
type HistoryFilterKey = 'all' | 'completed' | 'cancelled' | 'skipped';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'upcoming', label: 'Lịch khám sắp tới' },
  { key: 'history', label: 'Lịch sử lịch hẹn' },
];

const HISTORY_FILTERS: { key: HistoryFilterKey; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'completed', label: 'Đã hoàn thành' },
  { key: 'cancelled', label: 'Đã hủy' },
  { key: 'skipped', label: 'Đã bỏ qua' },
];

const UPCOMING_META = {
  label: 'Sắp tới',
  badgeBg: '#E6F2FC',
  badgeColor: PRIMARY,
  iconBg: '#E6F2FC',
  iconColor: PRIMARY,
  circleBg: '#E6F2FC',
};

const STATUS_META: Record<AppointmentStatus, typeof UPCOMING_META> = {
  confirmed: UPCOMING_META,
  pending: {
    label: 'Đang xử lý',
    badgeBg: '#FFF4D6',
    badgeColor: '#9A6700',
    iconBg: '#FFF4D6',
    iconColor: '#9A6700',
    circleBg: '#FFF4D6',
  },
  completed: {
    label: 'Đã khám',
    badgeBg: '#E3F6EA',
    badgeColor: '#1E8E4E',
    iconBg: '#E6F2FC',
    iconColor: PRIMARY,
    circleBg: '#E3F6EA',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeBg: '#FDE8E8',
    badgeColor: DANGER_TEXT,
    iconBg: '#FDE8E8',
    iconColor: DANGER_TEXT,
    circleBg: '#FDE8E8',
  },
  'waiting-payment': {
    label: 'Chờ thanh toán',
    badgeBg: '#FFF4D6',
    badgeColor: '#9A6700',
    iconBg: '#FFF4D6',
    iconColor: '#9A6700',
    circleBg: '#FFF4D6',
  },
  'no-show': {
    label: 'Vắng mặt',
    badgeBg: '#FDE8E8',
    badgeColor: DANGER_TEXT,
    iconBg: '#FDE8E8',
    iconColor: DANGER_TEXT,
    circleBg: '#FDE8E8',
  },
  incomplete: {
    label: 'Chưa hoàn tất',
    badgeBg: '#FFF4D6',
    badgeColor: '#9A6700',
    iconBg: '#FFF4D6',
    iconColor: '#9A6700',
    circleBg: '#FFF4D6',
  },
  skipped: {
    label: 'Đã bỏ qua',
    badgeBg: '#F1F4F8',
    badgeColor: MUTED_TEXT,
    iconBg: '#F1F4F8',
    iconColor: MUTED_TEXT,
    circleBg: '#F1F4F8',
  },
};

const showComingSoon = () => Alert.alert('Thông báo', 'Chức năng đang được phát triển');

function getTabForAppointment(
  appointment: Appointment,
  now: number,
): TabKey | null {
  if (
    appointment.status === 'cancelled' ||
    appointment.status === 'completed' ||
    appointment.status === 'skipped' ||
    appointment.status === 'no-show'
  ) {
    return 'history';
  }
  if (
    (appointment.status === 'confirmed' || appointment.status === 'pending') &&
    (!appointment.startsAt || new Date(appointment.startsAt).getTime() >= now)
  ) {
    return 'upcoming';
  }
  return null;
}

function getHistoryFilterForAppointment(
  appointment: Appointment,
): Exclude<HistoryFilterKey, 'all'> | null {
  if (appointment.status === 'completed') return 'completed';
  if (appointment.status === 'cancelled') return 'cancelled';
  if (appointment.status === 'skipped' || appointment.status === 'no-show') {
    return 'skipped';
  }
  return null;
}

type AppointmentHistoryScreenProps = {
  onPressBack?: () => void;
  onPressNewBooking?: () => void;
  onPressQrCheckIn?: (appointment: Appointment) => void;
  onPressReschedule?: (appointmentId: string, appointmentCode: string) => void;
  onPressCancel?: (appointmentId: string, appointmentCode: string) => void;
};

export default function AppointmentHistoryScreen({
  onPressBack,
  onPressQrCheckIn,
  onPressReschedule,
  onPressCancel,
}: AppointmentHistoryScreenProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [activeHistoryFilter, setActiveHistoryFilter] =
    useState<HistoryFilterKey>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [qrAppointment, setQrAppointment] = useState<Appointment | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setIsLoading(true);
      setErrorMessage(null);
      (async () => {
        try {
          const items = await getAppointments();
          if (active) setAppointments(items);
        } catch (error: unknown) {
          if (active) {
            setErrorMessage(
              getApiErrorMessage(error, 'Không thể tải lịch khám. Vui lòng thử lại.'),
            );
          }
        } finally {
          if (active) setIsLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [reloadKey]),
  );

  const counts = useMemo(() => {
    const now = Date.now();
    return appointments.reduce<Record<TabKey, number>>(
      (acc, appointment) => {
        const tab = getTabForAppointment(appointment, now);
        if (tab) acc[tab] += 1;
        return acc;
      },
      { upcoming: 0, history: 0 },
    );
  }, [appointments]);

  const historyCounts = useMemo(() => {
    return appointments.reduce<Record<HistoryFilterKey, number>>(
      (acc, appointment) => {
        const filter = getHistoryFilterForAppointment(appointment);
        if (filter) acc[filter] += 1;
        if (filter) acc.all += 1;
        return acc;
      },
      { all: 0, completed: 0, cancelled: 0, skipped: 0 },
    );
  }, [appointments]);

  const visibleAppointments = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    return appointments.filter(
      (a) =>
        getTabForAppointment(a, now) === activeTab &&
        (activeTab !== 'history' ||
          activeHistoryFilter === 'all' ||
          getHistoryFilterForAppointment(a) === activeHistoryFilter) &&
        (!q || [a.doctorName, a.specialty, a.code].some((v) => v.toLowerCase().includes(q))),
    );
  }, [appointments, activeTab, activeHistoryFilter, query]);

  const runNavigationAction = (
    fn?: (appointmentId: string, appointmentCode: string) => void,
  ) => {
    if (!selected) return;
    const target = selected;
    setSelected(null);
    if (fn) fn(target.id, target.code);
    else showComingSoon();
  };

  const openQrCheckIn = () => {
    if (!selected) return;
    const target = selected;
    setSelected(null);
    onPressQrCheckIn?.(target);
    setQrAppointment(target);
  };

  const isSelectedUpcoming =
    selected?.status === 'confirmed' &&
    getTabForAppointment(selected, Date.now()) === 'upcoming';
  const selectedMeta = selected ? STATUS_META[selected.status] : null;

  return (
    <ScreenContainer style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onPressBack} hitSlop={10}>
          <ArrowLeftIcon size={22} color={PRIMARY} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Lịch khám đã khám
        </Text>
        <View style={styles.headerActions}>
          <TouchableOpacity hitSlop={10} onPress={showComingSoon}>
            <HistoryIcon size={21} color={PRIMARY} />
          </TouchableOpacity>
          <TouchableOpacity hitSlop={10} onPress={showComingSoon}>
            <HelpCircleIcon size={21} color={PRIMARY} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchBox}>
        <SearchIcon size={18} color={MUTED_TEXT} />
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm bác sĩ, chuyên khoa, mã lịch..."
          placeholderTextColor="#94A3B8"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          allowFontScaling={false}
        />
        <SlidersIcon size={18} color={MUTED_TEXT} />
      </View>

      <View style={styles.tabRow}>
        {TABS.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, active && styles.tabActive]}
              activeOpacity={0.85}
              onPress={() => {
                setActiveTab(tab.key);
                if (tab.key === 'history') setActiveHistoryFilter('all');
              }}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
              <View style={[styles.tabCount, active && styles.tabCountActive]}>
                <Text style={[styles.tabCountText, active && styles.tabCountTextActive]}>
                  {counts[tab.key]}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeTab === 'history' ? (
        <View style={styles.historyFilterContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.historyFilterScroll}
            contentContainerStyle={styles.historyFilterRow}
          >
            {HISTORY_FILTERS.map((filter) => {
              const isActive = activeHistoryFilter === filter.key;
              return (
                <TouchableOpacity
                  key={filter.key}
                  style={[styles.historyFilter, isActive && styles.historyFilterActive]}
                  activeOpacity={0.85}
                  onPress={() => setActiveHistoryFilter(filter.key)}
                >
                  <Text
                    style={[
                      styles.historyFilterText,
                      isActive && styles.historyFilterTextActive,
                    ]}
                  >
                    {filter.label} ({historyCounts[filter.key]})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={PRIMARY} />
        </View>
      ) : errorMessage ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.85}
            onPress={() => setReloadKey((value) => value + 1)}
          >
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {visibleAppointments.length === 0 ? (
            <Text style={styles.emptyText}>Không có lịch khám nào</Text>
          ) : (
            visibleAppointments.map((item) => {
              const meta = STATUS_META[item.status];
              const isCancelled = item.status === 'cancelled';
              const isCompleted = item.status === 'completed';
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => setSelected(item)}
                >
                  <View style={styles.rowBetween}>
                    <View style={[styles.statusBadge, { backgroundColor: meta.badgeBg }]}>
                      {isCancelled ? (
                        <XCircleIcon size={13} color={meta.badgeColor} />
                      ) : (
                        <CheckCircleIcon size={13} color={meta.badgeColor} />
                      )}
                      <Text style={[styles.statusText, { color: meta.badgeColor }]} numberOfLines={1}>
                        {meta.label}
                      </Text>
                    </View>
                    <ChevronRightIcon size={18} color={DARK_TEXT} />
                  </View>

                  <View style={styles.cardBody}>
                    <View style={[styles.doctorIconBox, { backgroundColor: meta.iconBg }]}>
                      <StethoscopeIcon size={22} color={meta.iconColor} />
                    </View>
                    <View style={styles.doctorInfo}>
                      <Text style={styles.doctorName} numberOfLines={1}>
                        {item.doctorName}
                      </Text>
                      <Text style={styles.doctorSpecialty} numberOfLines={1}>
                        {item.specialty}
                      </Text>
                    </View>
                    <View style={[styles.rightCircle, { backgroundColor: meta.circleBg }]}>
                      {isCancelled ? (
                        <XCircleIcon size={24} color={meta.badgeColor} />
                      ) : isCompleted ? (
                        <CheckCircleIcon size={24} color={meta.badgeColor} />
                      ) : (
                        <CalendarIcon size={22} color={meta.badgeColor} />
                      )}
                    </View>
                  </View>

                  <View style={styles.cardDivider} />

                  <View style={styles.metaRow}>
                    <View style={styles.metaLeft}>
                      <CalendarIcon size={14} color={PRIMARY} />
                      <Text style={styles.metaText} numberOfLines={1}>
                        {item.time} • {item.weekday}, {item.date}
                      </Text>
                    </View>
                    <View style={styles.metaRight}>
                      <MapPinIcon size={14} color={PRIMARY} />
                      <Text style={styles.metaText} numberOfLines={1}>
                        {item.room}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}

      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSelected(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            {selected && selectedMeta ? (
              <>
                <View style={[styles.statusBadge, styles.modalStatusBadge, { backgroundColor: selectedMeta.badgeBg }]}>
                  {selected.status === 'cancelled' ? (
                    <XCircleIcon size={14} color={selectedMeta.badgeColor} />
                  ) : (
                    <CheckCircleIcon size={14} color={selectedMeta.badgeColor} />
                  )}
                  <Text style={[styles.statusText, { color: selectedMeta.badgeColor }]}>{selectedMeta.label}</Text>
                </View>

                <View style={styles.modalDoctorRow}>
                  <View style={[styles.modalDoctorIcon, { backgroundColor: selectedMeta.iconBg }]}>
                    <StethoscopeIcon size={24} color={selectedMeta.iconColor} />
                  </View>
                  <View style={styles.doctorInfo}>
                    <Text style={styles.modalDoctorName} numberOfLines={2}>
                      {selected.doctorName}
                    </Text>
                    <Text style={styles.doctorSpecialty} numberOfLines={1}>
                      {selected.specialty}
                    </Text>
                  </View>
                </View>

                <View style={styles.modalInfoBlock}>
                  <View style={styles.modalInfoRow}>
                    <View style={styles.modalInfoIcon}>
                      <QrCodeIcon size={16} color={PRIMARY} />
                    </View>
                    <View style={styles.modalInfoTextWrap}>
                      <Text style={styles.modalInfoLabel}>Mã check-in</Text>
                      <Text style={styles.modalCodeValue}>{selected.code}</Text>
                    </View>
                  </View>
                  <View style={styles.modalInfoDivider} />
                  <View style={styles.modalInfoRow}>
                    <View style={styles.modalInfoIcon}>
                      <ClockIcon size={16} color={PRIMARY} />
                    </View>
                    <View style={styles.modalInfoTextWrap}>
                      <Text style={styles.modalInfoLabel}>Thời gian khám</Text>
                      <Text style={styles.modalInfoValue}>
                        {selected.time}, {selected.weekday}
                      </Text>
                      <Text style={styles.modalInfoSub}>{selected.date}</Text>
                    </View>
                  </View>
                  <View style={styles.modalInfoDivider} />
                  <View style={styles.modalInfoRow}>
                    <View style={styles.modalInfoIcon}>
                      <MapPinIcon size={16} color={PRIMARY} />
                    </View>
                    <View style={styles.modalInfoTextWrap}>
                      <Text style={styles.modalInfoLabel}>Địa điểm khám</Text>
                      <Text style={styles.modalInfoValue}>{selected.room}</Text>
                      {selected.building ? <Text style={styles.modalInfoSub}>{selected.building}</Text> : null}
                    </View>
                  </View>
                </View>

                <View style={styles.modalActions}>
                  {isSelectedUpcoming ? (
                    <>
                      {selected.status === 'confirmed' ? (
                        <TouchableOpacity
                          style={styles.modalPrimaryBtn}
                          activeOpacity={0.85}
                          onPress={openQrCheckIn}
                        >
                          <QrCodeIcon size={18} color={COLORS.SURFACE} />
                          <Text style={styles.modalPrimaryBtnText}>Mã check-in</Text>
                        </TouchableOpacity>
                      ) : null}

                      <View style={styles.modalActionRow}>
                        <TouchableOpacity
                          style={styles.modalSoftBlueBtn}
                          activeOpacity={0.85}
                          onPress={() =>
                            runNavigationAction(onPressReschedule)
                          }
                        >
                          <CalendarClockIcon size={16} color={PRIMARY} />
                          <Text style={styles.modalSoftBlueBtnText}>Đổi lịch</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.modalDangerBtn}
                          activeOpacity={0.85}
                          onPress={() => runNavigationAction(onPressCancel)}
                        >
                          <XCircleIcon size={16} color={DANGER_TEXT} />
                          <Text style={styles.modalDangerBtnText}>Hủy lịch</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : null}

                  <TouchableOpacity
                    style={styles.modalCloseBtn}
                    activeOpacity={0.85}
                    onPress={() => setSelected(null)}
                  >
                    <Text style={styles.modalCloseBtnText}>Đóng</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={!!qrAppointment}
        transparent
        animationType="fade"
        onRequestClose={() => setQrAppointment(null)}
      >
        <Pressable
          style={styles.qrModalBackdrop}
          onPress={() => setQrAppointment(null)}
        >
          <Pressable style={styles.qrModalCard} onPress={() => {}}>
            {qrAppointment ? (
              <>
                <View style={styles.qrModalHeader}>
                  <View style={styles.qrModalTitleBlock}>
                    <Text style={styles.qrModalTitle}>Mã check-in</Text>
                    <Text style={styles.qrModalSubtitle}>
                      Dùng khi đến phòng khám để tiếp đón nhanh
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.qrCloseButton}
                    accessibilityLabel="Đóng mã check-in"
                    onPress={() => setQrAppointment(null)}
                  >
                    <Text style={styles.qrCloseText}>×</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.checkInCode}>{qrAppointment.code}</Text>

                <View style={styles.qrInfoCard}>
                  <View style={styles.qrInfoRow}>
                    <Text style={styles.qrInfoLabel}>Bác sĩ</Text>
                    <Text style={styles.qrInfoValue}>{qrAppointment.doctorName}</Text>
                  </View>
                  <View style={styles.qrInfoRow}>
                    <Text style={styles.qrInfoLabel}>Giờ khám</Text>
                    <Text style={styles.qrInfoValue}>
                      {qrAppointment.time}, {qrAppointment.weekday} • {qrAppointment.date}
                    </Text>
                  </View>
                  <View style={styles.qrInfoRow}>
                    <Text style={styles.qrInfoLabel}>Phòng</Text>
                    <Text style={styles.qrInfoValue}>{qrAppointment.room}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.qrDoneButton}
                  activeOpacity={0.85}
                  onPress={() => setQrAppointment(null)}
                >
                  <Text style={styles.qrDoneButtonText}>Đóng</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#F6F9FF' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: {
    paddingHorizontal: 24,
    textAlign: 'center',
    fontFamily: FONTS.REGULAR,
    fontSize: 13.5,
    color: DANGER_TEXT,
  },
  retryButton: { marginTop: 12, paddingHorizontal: 16, paddingVertical: 8 },
  retryText: { fontFamily: FONTS.BOLD, fontSize: 14, color: PRIMARY },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 52, paddingHorizontal: 16 },
  headerTitle: { flex: 1, fontFamily: FONTS.BOLD, fontSize: 17, color: DARK_TEXT },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 44,
    marginHorizontal: 16,
    marginTop: 4,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2EBF5',
    backgroundColor: COLORS.SURFACE,
  },
  searchInput: { flex: 1, height: 44, fontFamily: FONTS.REGULAR, fontSize: 13.5, color: DARK_TEXT },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 7,
    borderRadius: 18,
    backgroundColor: '#EAF1F8',
  },
  tabActive: { backgroundColor: PRIMARY },
  tabText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11, color: DARK_TEXT, textAlign: 'center' },
  tabTextActive: { color: COLORS.SURFACE },
  tabCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: '#D9E4F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountActive: { backgroundColor: COLORS.SURFACE },
  tabCountText: { fontFamily: FONTS.BOLD, fontSize: 11, color: MUTED_TEXT },
  tabCountTextActive: { color: PRIMARY },
  historyFilterContainer: {
    height: 52,
    marginTop: 12,
    marginBottom: 8,
    flexGrow: 0,
    flexShrink: 0,
  },
  historyFilterScroll: { flexGrow: 0 },
  historyFilterRow: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  historyFilter: {
    height: 38,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#DCE6F0',
    backgroundColor: COLORS.SURFACE,
  },
  historyFilterActive: { borderColor: PRIMARY, backgroundColor: PRIMARY },
  historyFilterText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11, color: MUTED_TEXT },
  historyFilterTextActive: { color: COLORS.SURFACE },
  listContent: { gap: 12, paddingHorizontal: 16, paddingBottom: 24 },
  emptyText: { paddingVertical: 36, textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 13.5, color: MUTED_TEXT },
  card: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E6EEF8',
    backgroundColor: COLORS.SURFACE,
    shadowColor: DARK_TEXT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9999 },
  statusText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11.5 },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  doctorIconBox: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  doctorInfo: { flex: 1, gap: 3 },
  doctorName: { fontFamily: FONTS.BOLD, fontSize: 15, color: DARK_TEXT },
  doctorSpecialty: { fontFamily: FONTS.REGULAR, fontSize: 12.5, color: MUTED_TEXT },
  rightCircle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  cardDivider: { height: 1, backgroundColor: '#EEF3F9', marginVertical: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metaLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaRight: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontFamily: FONTS.REGULAR, fontSize: 12, color: DARK_TEXT },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 41, 66, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    padding: 20,
    borderRadius: 24,
    backgroundColor: COLORS.SURFACE,
    shadowColor: DARK_TEXT,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 8,
  },
  modalStatusBadge: { alignSelf: 'flex-start', paddingVertical: 5 },
  modalDoctorRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  modalDoctorIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  modalDoctorName: { fontFamily: FONTS.BOLD, fontSize: 16, lineHeight: 22, color: DARK_TEXT },
  modalInfoBlock: {
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6EEF8',
    backgroundColor: '#F8FBFF',
    gap: 12,
  },
  modalInfoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  modalInfoIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#E6F2FC', alignItems: 'center', justifyContent: 'center' },
  modalInfoTextWrap: { flex: 1, gap: 2 },
  modalInfoLabel: { fontFamily: FONTS.REGULAR, fontSize: 11.5, color: MUTED_TEXT },
  modalCodeValue: { fontFamily: FONTS.BOLD, fontSize: 14, color: PRIMARY, letterSpacing: 0.4 },
  modalInfoValue: { fontFamily: FONTS.BOLD, fontSize: 14, color: DARK_TEXT },
  modalInfoSub: { fontFamily: FONTS.REGULAR, fontSize: 12.5, color: MUTED_TEXT },
  modalInfoDivider: { height: 1, backgroundColor: '#E6EEF8' },
  modalActions: { marginTop: 16, gap: 10 },
  modalActionRow: { flexDirection: 'row', gap: 10 },
  modalPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    backgroundColor: PRIMARY,
  },
  modalPrimaryBtnText: { fontFamily: FONTS.BOLD, fontSize: 14, color: COLORS.SURFACE },
  modalSoftBlueBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CFE2F6',
    backgroundColor: '#EBF4FC',
  },
  modalSoftBlueBtnText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 13.5, color: PRIMARY },
  modalDangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F8D4D4',
    backgroundColor: '#FDECEC',
  },
  modalDangerBtnText: { fontFamily: FONTS.BOLD, fontSize: 13.5, color: DANGER_TEXT },
  modalCloseBtn: { alignItems: 'center', justifyContent: 'center', height: 42, borderRadius: 14, backgroundColor: '#F1F5F9' },
  modalCloseBtnText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 13.5, color: MUTED_TEXT },
  qrModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 41, 66, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  qrModalCard: {
    width: '100%',
    maxWidth: 380,
    padding: 20,
    borderRadius: 24,
    backgroundColor: COLORS.SURFACE,
    alignItems: 'center',
  },
  qrModalHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 16,
  },
  qrModalTitleBlock: { flex: 1 },
  qrModalTitle: { fontFamily: FONTS.BOLD, fontSize: 18, color: DARK_TEXT },
  qrModalSubtitle: {
    marginTop: 4,
    fontFamily: FONTS.REGULAR,
    fontSize: 12,
    lineHeight: 18,
    color: MUTED_TEXT,
  },
  qrCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrCloseText: { marginTop: -3, fontFamily: FONTS.REGULAR, fontSize: 25, color: MUTED_TEXT },
  checkInCode: {
    marginTop: 14,
    fontFamily: FONTS.BOLD,
    fontSize: 24,
    letterSpacing: 1,
    textAlign: 'center',
    color: DARK_TEXT,
  },
  qrInfoCard: {
    width: '100%',
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    backgroundColor: '#EFF6FF',
    gap: 10,
  },
  qrInfoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  qrInfoLabel: { flexShrink: 0, fontFamily: FONTS.REGULAR, fontSize: 12, color: MUTED_TEXT },
  qrInfoValue: {
    flex: 1,
    textAlign: 'right',
    fontFamily: FONTS.BOLD,
    fontSize: 12,
    lineHeight: 17,
    color: DARK_TEXT,
  },
  qrDoneButton: {
    width: '100%',
    height: 44,
    marginTop: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY,
  },
  qrDoneButtonText: { fontFamily: FONTS.BOLD, fontSize: 14, color: COLORS.SURFACE },
});