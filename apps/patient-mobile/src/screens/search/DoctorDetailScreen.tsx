import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ClipboardPulseIcon,
  HeartPulseIcon,
  MapPinIcon,
  StethoscopeIcon,
  UserIcon,
} from '../../components/icons';
import {
  ArrowLeftIcon,
  ScanIcon,
  ShieldCheckIcon,
  StarIcon,
  type BookingIconProps,
} from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import {
  getDoctorProfile,
  type DoctorProfile,
  type StrengthIconKey,
} from '../../services/doctorProfileService';
import {
  getDoctorScheduleDays,
  getDoctorTimeSlots,
  type ScheduleDay,
  type ShiftId,
  type TimeSlot,
} from '../../services/scheduleService';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

type SvgIconProps = { size?: number; color?: string; fill?: string; strokeWidth?: number };

function SvgIcon({
  size = 20,
  color = COLORS.PRIMARY,
  fill = 'none',
  strokeWidth = 2,
  children,
}: SvgIconProps & { children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

const HeartIcon = (props: SvgIconProps) => (
  <SvgIcon {...props}>
    <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </SvgIcon>
);

const MessageIcon = (props: SvgIconProps) => (
  <SvgIcon {...props}>
    <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </SvgIcon>
);

const CalendarPlusIcon = (props: SvgIconProps) => (
  <SvgIcon {...props}>
    <Path d="M8 2v4M16 2v4M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8M3 10h18M16 19h6M19 16v6" />
  </SvgIcon>
);

const SCREEN_PADDING = 16;
const NAVY = '#005B8D';
const DARK_TEXT = '#0F2942';
const MUTED_TEXT = '#64748B';
const SUCCESS_TEXT = '#16A34A';
const SUCCESS_BG = '#E6F7EE';
const RATING_COLOR = '#F59E0B';
const MS_PER_DAY = 86400000;

const STRENGTH_ICONS: Record<StrengthIconKey, ComponentType<BookingIconProps>> = {
  CORONARY: HeartPulseIcon,
  HYPERTENSION: ClipboardPulseIcon,
  HEART_FAILURE: HeartIcon,
  DOPPLER: ScanIcon,
  INTERVENTION: StethoscopeIcon,
};

const STRENGTH_STYLES: Record<StrengthIconKey, { bg: string; icon: string }> = {
  CORONARY: { bg: '#EBF3FF', icon: '#3B82F6' },
  HYPERTENSION: { bg: '#E6F7EE', icon: '#16A34A' },
  HEART_FAILURE: { bg: '#FEECEF', icon: '#E11D48' },
  DOPPLER: { bg: '#FEF6E4', icon: '#D97706' },
  INTERVENTION: { bg: '#EEF5FC', icon: NAVY },
};

const SESSION_LABELS: Record<ShiftId, string> = {
  MORNING: 'Sáng',
  AFTERNOON: 'Chiều',
};

type SlotItem = {
  slot: TimeSlot;
  sessionLabel: string;
};

const pad = (value: number) => String(value).padStart(2, '0');
const formatNumber = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const getWeekIndex = (year: number, month: number, day: number) =>
  Math.floor((Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY) + 3) / 7);

const getWeekOffset = (day: ScheduleDay) => {
  const now = new Date();
  return (
    getWeekIndex(day.year, day.month, day.day) -
    getWeekIndex(now.getFullYear(), now.getMonth() + 1, now.getDate())
  );
};

const getDayCaption = (day: ScheduleDay, index: number) => {
  if (index === 0) return 'Hôm nay';
  if (index === 1) return 'Ngày mai';
  const offset = getWeekOffset(day);
  if (offset <= 0) return 'Tuần này';
  if (offset === 1) return 'Tuần tới';
  return 'Tuần sau';
};

type DoctorDetailScreenProps = {
  doctorId: string;
  onPressBack?: () => void;
  onPressBook?: () => void;
  onPressChat?: () => void;
};

export default function DoctorDetailScreen({
  doctorId,
  onPressBack,
  onPressBook,
  onPressChat,
}: DoctorDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<DoctorProfile | null>(null);
  const [days, setDays] = useState<ScheduleDay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDays, setIsLoadingDays] = useState(true);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [isIntroExpanded, setIsIntroExpanded] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    setProfile(null);
    setDays([]);
    setSelectedDateKey(null);
    setSlots([]);
    setSelectedSlotId(null);
    setSlotsError(null);
    setProfileError(null);
    setScheduleError(null);
    setIsLoading(true);
    setIsLoadingDays(true);

    getDoctorProfile(doctorId, controller.signal)
      .then((profileData) => {
        if (isActive) setProfile(profileData);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setProfileError(
            error instanceof Error ? error.message : 'Không thể tải thông tin bác sĩ.',
          );
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    getDoctorScheduleDays(doctorId, controller.signal)
      .then((dayData) => {
        if (!isActive) return;
        setDays(dayData);
        const firstOpenDay = dayData.find((item) => !item.isFullyBooked);
        setSelectedDateKey(firstOpenDay ? firstOpenDay.dateKey : null);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setScheduleError(
            error instanceof Error ? error.message : 'Không thể tải lịch khám.',
          );
        }
      })
      .finally(() => {
        if (isActive) setIsLoadingDays(false);
      });
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [doctorId]);

  useEffect(() => {
    setSelectedSlotId(null);
    if (!selectedDateKey) {
      setSlots([]);
      setSlotsError(null);
      setIsLoadingSlots(false);
      return undefined;
    }
    let isActive = true;
    const controller = new AbortController();
    setSlots([]);
    setIsLoadingSlots(true);
    setSlotsError(null);
    getDoctorTimeSlots(doctorId, selectedDateKey, controller.signal)
      .then((shifts) => {
        if (!isActive) return;
        const items = shifts.flatMap((shift) =>
          shift.slots
            .filter((slot) => slot.isAvailable)
            .map((slot) => ({ slot, sessionLabel: SESSION_LABELS[shift.id] })),
        );
        setSlots(items);
        setSelectedSlotId(items[0] ? items[0].slot.id : null);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setSlots([]);
          setSlotsError(
            error instanceof Error ? error.message : 'Không thể tải khung giờ trống.',
          );
        }
      })
      .finally(() => {
        if (isActive) setIsLoadingSlots(false);
      });
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [doctorId, selectedDateKey]);

  const selectedDay = days.find((item) => item.dateKey === selectedDateKey) ?? days[0];
  const monthLabel = selectedDay ? `Tháng ${pad(selectedDay.month)}/${selectedDay.year}` : '';

  const renderDoctorCard = (doctor: DoctorProfile) => (
    <View style={styles.card}>
      <View style={styles.doctorTop}>
        <View>
          {doctor.photoUrl ? (
            <Image source={{ uri: doctor.photoUrl }} style={styles.photo} />
          ) : (
            <View style={[styles.photo, styles.photoPlaceholder]}>
              <UserIcon size={32} color={NAVY} strokeWidth={1.6} />
            </View>
          )}
          <View style={styles.verifiedBadge}>
            <ShieldCheckIcon size={11} color={COLORS.SURFACE} />
          </View>
        </View>

        <View style={styles.doctorMeta}>
          <Text style={styles.doctorName} numberOfLines={1}>
            {doctor.fullName}
          </Text>
          <Text style={styles.doctorPosition} numberOfLines={1}>
            {doctor.position}
          </Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCol}>
          <View style={styles.ratingRow}>
            <StarIcon size={13} color={RATING_COLOR} />
            <Text style={styles.statValue}>
              {doctor.rating === null ? '—' : doctor.rating.toFixed(1)}
            </Text>
          </View>
          <Text style={styles.statLabel} numberOfLines={1}>
            {doctor.reviewCount === null
              ? 'Chưa có đánh giá'
              : `${formatNumber(doctor.reviewCount)}+ đánh giá`}
          </Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statCol}>
          <Text style={styles.statValue} numberOfLines={1}>
            {doctor.experienceYears === null ? '—' : `${doctor.experienceYears}+ năm`}
          </Text>
          <Text style={styles.statLabel} numberOfLines={1}>
            Kinh nghiệm
          </Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statCol}>
          <Text style={styles.statValue} numberOfLines={1}>
            {doctor.treatedCases === null ? '—' : `${formatNumber(doctor.treatedCases)}+`}
          </Text>
          <Text style={styles.statLabel} numberOfLines={1}>
            Ca điều trị
          </Text>
        </View>
      </View>
    </View>
  );

  const renderSchedule = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Lịch khám sắp tới</Text>
        <Text style={styles.monthText}>{monthLabel}</Text>
      </View>

      {isLoadingDays ? (
        <View style={styles.scheduleState}>
          <ActivityIndicator color={NAVY} />
        </View>
      ) : scheduleError ? (
        <Text style={styles.errorText}>{scheduleError}</Text>
      ) : days.length === 0 ? (
        <Text style={styles.emptyText}>Chưa có lịch khám trong thời gian tới.</Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayRow}
          style={styles.horizontalBleed}
        >
          {days.map((day, index) => {
            const isSelected = day.dateKey === selectedDateKey;
            return (
              <TouchableOpacity
                key={day.dateKey}
                style={[
                  styles.dayCard,
                  isSelected && styles.dayCardSelected,
                  day.isFullyBooked && styles.dayCardDisabled,
                ]}
                activeOpacity={0.85}
                disabled={day.isFullyBooked}
                onPress={() => setSelectedDateKey(day.dateKey)}
              >
                <Text
                  style={[styles.dayCaption, isSelected && styles.dayTextSelected]}
                  numberOfLines={1}
                >
                  {getDayCaption(day, index)}
                </Text>
                <Text
                  style={[
                    styles.dayNumber,
                    isSelected && styles.dayTextSelected,
                    day.isFullyBooked && styles.dayNumberDisabled,
                  ]}
                  numberOfLines={1}
                >
                  {day.day}
                </Text>
                <Text
                  style={[styles.dayWeekday, isSelected && styles.dayTextSelected]}
                  numberOfLines={1}
                >
                  {day.weekdayLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.slotHeader}>
        <Text style={styles.slotLabel}>Khung giờ trống</Text>
        <View style={styles.countChip}>
          <Text style={styles.countText}>{slots.length} ca trống</Text>
        </View>
      </View>

      {isLoadingSlots ? (
        <View style={styles.scheduleState}>
          <ActivityIndicator color={NAVY} />
        </View>
      ) : slotsError ? (
        <Text style={styles.errorText}>{slotsError}</Text>
      ) : slots.length === 0 ? (
        <Text style={styles.emptyText}>Chưa có khung giờ trống trong ngày này.</Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.slotRow}
          style={styles.horizontalBleed}
        >
          {slots.map(({ slot, sessionLabel }) => {
            const isSelected = slot.id === selectedSlotId;
            return (
              <TouchableOpacity
                key={slot.id}
                style={[styles.slotCard, isSelected && styles.slotCardSelected]}
                activeOpacity={0.85}
                onPress={() => setSelectedSlotId(slot.id)}
              >
                <Text
                  style={[styles.slotTime, isSelected && styles.slotTimeSelected]}
                  numberOfLines={1}
                >
                  {slot.startTime} - {slot.endTime}
                </Text>
                <Text style={styles.slotSession} numberOfLines={1}>
                  {sessionLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  const renderIntroduction = (doctor: DoctorProfile) => (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Chuyên môn</Text>
      <Text
        style={styles.introText}
        numberOfLines={isIntroExpanded ? undefined : 3}
      >
        {doctor.introduction}
      </Text>
      {doctor.introduction.length > 110 ? (
        <TouchableOpacity
          hitSlop={8}
          onPress={() => setIsIntroExpanded((prev) => !prev)}
          style={styles.expandButton}
        >
          <Text style={styles.expandText}>
            {isIntroExpanded ? 'Thu gọn' : 'Xem thêm'}
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.tagWrap}>
        {doctor.strengths.map((strength) => {
          const Icon = STRENGTH_ICONS[strength.iconKey];
          const palette = STRENGTH_STYLES[strength.iconKey];
          return (
            <View key={strength.id} style={[styles.tag, { backgroundColor: palette.bg }]}>
              <Icon size={13} color={palette.icon} />
              <Text style={styles.tagText}>{strength.label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );

  const renderLocation = (doctor: DoctorProfile) => (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Phòng khám</Text>
      <View style={styles.locationRow}>
        <View style={styles.locationIcon}>
          <MapPinIcon size={18} color={NAVY} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.locationTitle} numberOfLines={1}>
            {doctor.clinicName}
          </Text>
          <Text style={styles.locationAddress} numberOfLines={2}>
            {doctor.clinicAddress}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderBody = () => {
    if (isLoading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={NAVY} />
        </View>
      );
    }
    if (!profile) {
      return (
        <View style={styles.centered}>
          <Text style={profileError ? styles.errorText : styles.emptyText}>
            {profileError || 'Không tìm thấy thông tin bác sĩ.'}
          </Text>
        </View>
      );
    }
    return (
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {renderDoctorCard(profile)}
        {renderSchedule()}
        {renderIntroduction(profile)}
        {renderLocation(profile)}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity hitSlop={10} onPress={onPressBack} style={styles.headerSide}>
          <ArrowLeftIcon size={22} color={DARK_TEXT} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Thông tin Bác sĩ</Text>
        <View style={styles.headerSide} />
      </View>

      {renderBody()}

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {onPressChat ? (
          <TouchableOpacity
            style={styles.chatButton}
            activeOpacity={0.85}
            onPress={onPressChat}
          >
            <MessageIcon size={20} color={NAVY} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.bookButton} activeOpacity={0.85} onPress={onPressBook}>
          <CalendarPlusIcon size={18} color="#FFFFFF" />
          <Text style={styles.bookText}>Đặt lịch</Text>
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { backgroundColor: '#F6F9FF', paddingBottom: 0 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  scheduleState: { alignItems: 'center', paddingVertical: 16 },
  emptyText: { fontFamily: FONTS.REGULAR, fontSize: 13, color: MUTED_TEXT },
  errorText: {
    paddingVertical: 12,
    fontFamily: FONTS.REGULAR,
    fontSize: 13,
    color: '#B42318',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SCREEN_PADDING,
    paddingVertical: 12,
    backgroundColor: COLORS.SURFACE,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EFF7',
  },
  headerSide: { width: 32 },
  headerTitle: { fontFamily: FONTS.BOLD, fontSize: 17, color: DARK_TEXT },

  content: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 20, gap: 12 },
  card: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6EEF8',
    backgroundColor: COLORS.SURFACE,
  },

  doctorTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 64, height: 64, borderRadius: 16 },
  photoPlaceholder: {
    backgroundColor: '#EBF4FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.SURFACE,
    backgroundColor: NAVY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorMeta: { flex: 1, gap: 4 },
  doctorName: { fontFamily: FONTS.BOLD, fontSize: 17, lineHeight: 22, color: DARK_TEXT },
  doctorPosition: { fontFamily: FONTS.REGULAR, fontSize: 13, lineHeight: 18, color: MUTED_TEXT },

  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F8',
  },
  statCol: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1, height: 26, backgroundColor: '#E6EEF8' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statValue: { fontFamily: FONTS.BOLD, fontSize: 14, color: DARK_TEXT },
  statLabel: { fontFamily: FONTS.REGULAR, fontSize: 11.5, color: MUTED_TEXT },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { fontFamily: FONTS.BOLD, fontSize: 15, color: DARK_TEXT },
  monthText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12.5, color: NAVY },

  horizontalBleed: { flexGrow: 0, marginHorizontal: -14 },
  dayRow: { gap: 8, paddingHorizontal: 14 },
  dayCard: {
    width: 64,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6F2',
    backgroundColor: COLORS.SURFACE,
  },
  dayCardSelected: { borderColor: NAVY, backgroundColor: NAVY },
  dayCardDisabled: { backgroundColor: '#F3F6FA' },
  dayCaption: { fontFamily: FONTS.SEMI_BOLD, fontSize: 10, color: MUTED_TEXT },
  dayNumber: { marginTop: 2, fontFamily: FONTS.BOLD, fontSize: 18, color: DARK_TEXT },
  dayNumberDisabled: { color: '#94A3B8', textDecorationLine: 'line-through' },
  dayWeekday: { marginTop: 1, fontFamily: FONTS.REGULAR, fontSize: 10.5, color: MUTED_TEXT },
  dayTextSelected: { color: '#FFFFFF' },

  slotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 8,
  },
  slotLabel: { fontFamily: FONTS.SEMI_BOLD, fontSize: 13.5, color: DARK_TEXT },
  countChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    backgroundColor: SUCCESS_BG,
  },
  countText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11, color: SUCCESS_TEXT },
  slotRow: { gap: 8, paddingHorizontal: 14 },
  slotCard: {
    width: 112,
    height: 54,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6F2',
    backgroundColor: COLORS.SURFACE,
  },
  slotCardSelected: { borderColor: NAVY, backgroundColor: '#EBF4FC' },
  slotTime: {
    fontFamily: FONTS.BOLD,
    fontSize: 12.5,
    lineHeight: 16,
    color: DARK_TEXT,
    fontVariant: ['tabular-nums'],
  },
  slotTimeSelected: { color: NAVY },
  slotSession: {
    marginTop: 3,
    fontFamily: FONTS.REGULAR,
    fontSize: 11.5,
    lineHeight: 14,
    color: MUTED_TEXT,
  },

  introText: {
    marginTop: 6,
    fontFamily: FONTS.REGULAR,
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
  },
  expandButton: { alignSelf: 'flex-start', marginTop: 4 },
  expandText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12.5, color: NAVY },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  tagText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11.5, color: DARK_TEXT },

  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  locationIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EBF4FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTitle: { fontFamily: FONTS.BOLD, fontSize: 13.5, color: DARK_TEXT },
  locationAddress: {
    marginTop: 2,
    fontFamily: FONTS.REGULAR,
    fontSize: 12,
    lineHeight: 17,
    color: MUTED_TEXT,
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SCREEN_PADDING,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E8EFF7',
    backgroundColor: COLORS.SURFACE,
  },
  chatButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#EBF4FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookButton: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: NAVY,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bookText: { fontFamily: FONTS.BOLD, fontSize: 14.5, color: '#FFFFFF' },
});