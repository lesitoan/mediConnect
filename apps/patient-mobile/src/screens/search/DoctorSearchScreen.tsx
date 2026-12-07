import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ArrowLeftIcon,
  BotIcon,
  BriefcaseMedicalIcon,
  HeartPulseIcon,
  HelpCircleIcon,
  SearchIcon,
  SlidersIcon,
  StarIcon,
  StethoscopeIcon,
  XCircleIcon,
} from '../../components/icons';
import { COLORS, FONTS } from '../../constants/theme';
import {
  getSearchDoctors,
  getSearchSpecialties,
  type SearchDoctor,
  type SearchSpecialty,
} from '../../services/doctorSearchService';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

const NAVY = '#005B8D';
const STAR = '#F59E0B';
const GREEN = '#16A34A';
const GREEN_BG = '#E6F7EE';
const BLUE_BG = '#E8F3FC';

type TabId = 'doctor' | 'specialty';
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

function SmileIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={2} />
      <Path
        d="M8 14c1 1.5 2.3 2.2 4 2.2s3-.7 4-2.2"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Circle cx={9} cy={9.8} r={1.1} fill={color} />
      <Circle cx={15} cy={9.8} r={1.1} fill={color} />
    </Svg>
  );
}

function CheckIcon({ color = '#FFFFFF' }: { color?: string }) {
  return (
    <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
      <Path
        d="m5 12.5 4.5 4.5L19 7.5"
        stroke={color}
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

type SpecialtyIconKey = 'HEART_PULSE' | 'MEDICAL' | 'STETHOSCOPE' | 'SMILE' | 'EYE';

type SpecialtyVisual = {
  iconKey: SpecialtyIconKey;
  bg: string;
  color: string;
};

const OTHER_SPECIALTY_VISUALS: SpecialtyVisual[] = [
  { iconKey: 'STETHOSCOPE', bg: '#E8F3FC', color: NAVY },
  { iconKey: 'HEART_PULSE', bg: '#FEECEF', color: '#D93848' },
  { iconKey: 'MEDICAL', bg: '#E6F7EE', color: '#16A34A' },
  { iconKey: 'SMILE', bg: '#FEF6E4', color: '#D97706' },
];

function getSpecialtyVisual(name: string, index: number): SpecialtyVisual {
  const normalizedName = normalize(name);
  if (normalizedName.includes('tim mach')) {
    return { iconKey: 'HEART_PULSE', bg: '#FEECEF', color: '#D93848' };
  }
  if (normalizedName.includes('nhi')) {
    return { iconKey: 'SMILE', bg: '#E6F7EE', color: '#16A34A' };
  }
  if (
    (normalizedName.includes('noi') || normalizedName.includes('ngoai')) &&
    (normalizedName.includes('tong quat') || normalizedName.includes('general'))
  ) {
    return { iconKey: 'MEDICAL', bg: '#E8F3FC', color: NAVY };
  }
  if (normalizedName.includes('da lieu')) {
    return { iconKey: 'SMILE', bg: '#F3E8FF', color: '#9333EA' };
  }
  if (normalizedName.includes('mat')) {
    return { iconKey: 'EYE', bg: '#FEF6E4', color: '#D97706' };
  }
  if (normalizedName.includes('co xuong khop') || normalizedName.includes('xuong khop')) {
    return { iconKey: 'STETHOSCOPE', bg: '#EAF1F8', color: '#475569' };
  }
  if (normalizedName.includes('san') && normalizedName.includes('phu')) {
    return { iconKey: 'HEART_PULSE', bg: '#FCE7F3', color: '#DB2777' };
  }
  if (normalizedName.includes('tai mui hong')) {
    return { iconKey: 'STETHOSCOPE', bg: '#E0F2FE', color: '#0284C7' };
  }
  return OTHER_SPECIALTY_VISUALS[index % OTHER_SPECIALTY_VISUALS.length];
}

function SpecialtyIcon({
  iconKey,
  color,
}: {
  iconKey: SpecialtyIconKey;
  color: string;
}) {
  if (iconKey === 'HEART_PULSE') return <HeartPulseIcon size={22} color={color} />;
  if (iconKey === 'MEDICAL') return <BriefcaseMedicalIcon size={22} color={color} />;
  if (iconKey === 'STETHOSCOPE') return <StethoscopeIcon size={22} color={color} />;
  if (iconKey === 'SMILE') return <SmileIcon color={color} />;
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

type SearchScreenProps = {
  onPressBack?: () => void;
  onPressHelp?: () => void;
  onPressFilter?: () => void;
  onPressAllSpecialties?: () => void;
  onPressViewDetail?: (doctor: SearchDoctor) => void;
  onPressBook?: (doctor: SearchDoctor) => void;
  onPressAskAI?: () => void;
};

export default function DoctorSearchScreen({
  onPressBack,
  onPressHelp,
  onPressFilter,
  onPressViewDetail,
  onPressBook,
  onPressAskAI,
}: SearchScreenProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TabId>('doctor');
  const [specialtyId, setSpecialtyId] = useState<string | null>(null);
  const [onlyToday, setOnlyToday] = useState(false);
  const [sortByRating, setSortByRating] = useState(true);
  const [specialtyItems, setSpecialties] = useState<SearchSpecialty[]>([]);
  const [doctorItems, setDoctors] = useState<SearchDoctor[]>([]);
  const [isLoadingSpecialties, setIsLoadingSpecialties] = useState(true);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(true);
  const [specialtiesError, setSpecialtiesError] = useState<string | null>(null);
  const [doctorsError, setDoctorsError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let isActive = true;

    getSearchSpecialties(controller.signal)
      .then((items) => {
        if (isActive) {
          setSpecialties(items);
          setSpecialtiesError(null);
        }
      })
      .catch((error: unknown) => {
        if (isActive) {
          setSpecialtiesError(
            error instanceof Error ? error.message : 'Không thể tải chuyên khoa.',
          );
        }
      })
      .finally(() => {
        if (isActive) setIsLoadingSpecialties(false);
      });

    return () => {
      isActive = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    setIsLoadingDoctors(true);
    setDoctorsError(null);
    const matchingSpecialtyIds = query.trim()
      ? specialtyItems
          .filter((item) =>
            normalize(`${item.name} ${item.sub} ${item.code}`).includes(normalize(query)),
          )
          .map((item) => item.id)
      : [];
    const timeout = setTimeout(() => {
      getSearchDoctors(query, specialtyId, matchingSpecialtyIds, controller.signal)
        .then((items) => {
          if (isActive) setDoctors(items);
        })
        .catch((error: unknown) => {
          if (isActive) {
            setDoctorsError(
              error instanceof Error ? error.message : 'Không thể tải danh sách bác sĩ.',
            );
            setDoctors([]);
          }
        })
        .finally(() => {
          if (isActive) setIsLoadingDoctors(false);
        });
    }, 250);

    return () => {
      isActive = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, specialtyId, specialtyItems]);

  const specialtyName = (id: string) =>
    specialtyItems.find((item) => item.id === id)?.name ?? '';

  const visibleDoctors = useMemo(() => {
    const q = normalize(query);
    const list = doctorItems.filter((doc) => {
      if (specialtyId && doc.specialtyId !== specialtyId) return false;
      if (onlyToday && doc.availability !== 'today') return false;
      if (!q) return true;
      const haystack = normalize(
        `${doc.name} ${doc.position} ${doc.degree} ${specialtyName(doc.specialtyId)}`,
      );
      return haystack.includes(q);
    });
    return [...list].sort((a, b) => {
      const primary = sortByRating
        ? (b.rating ?? -1) - (a.rating ?? -1)
        : (b.experienceYears ?? -1) - (a.experienceYears ?? -1);
      return primary || a.name.localeCompare(b.name);
    });
  }, [query, specialtyId, onlyToday, sortByRating, specialtyItems, doctorItems, specialtyName]);

  const visibleSpecialties = useMemo(() => {
    const q = normalize(query);
    if (!q) return specialtyItems;
    return specialtyItems.filter((s) =>
      normalize(`${s.name} ${s.sub} ${s.code}`).includes(q),
    );
  }, [query, specialtyItems]);

  const isAllActive = !specialtyId && !onlyToday;

  const handlePressFilter = () => {
    if (onPressFilter) {
      onPressFilter();
      return;
    }
    setSortByRating((prev) => !prev);
  };

  return (
    <ScreenContainer style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onPressBack} hitSlop={10} style={styles.headerSide}>
          <ArrowLeftIcon size={22} color={NAVY} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {tab === 'doctor' ? 'Tra cứu Bác sĩ' : 'Tra cứu Chuyên khoa'}
        </Text>
        <TouchableOpacity
          onPress={onPressHelp}
          hitSlop={10}
          style={[styles.headerSide, styles.headerSideRight]}
        >
          <HelpCircleIcon size={22} color={NAVY} />
        </TouchableOpacity>
      </View>

      <View style={styles.topControls}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <SearchIcon size={18} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder={
                tab === 'doctor' ? 'Tìm tên bác sĩ, chuyên khoa...' : 'Tìm chuyên khoa...'
              }
              placeholderTextColor="#94A3B8"
              value={query}
              onChangeText={setQuery}
              maxLength={100}
              allowFontScaling={false}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <TouchableOpacity hitSlop={10} onPress={() => setQuery('')}>
                <XCircleIcon size={18} color="#94A3B8" />
              </TouchableOpacity>
            ) : null}
          </View>

          {tab === 'doctor' ? (
            <TouchableOpacity
              style={[styles.filterButton, !sortByRating && styles.filterButtonActive]}
              activeOpacity={0.8}
              onPress={handlePressFilter}
            >
              <SlidersIcon size={20} color={sortByRating ? NAVY : '#FFFFFF'} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.segment}>
          <TouchableOpacity
            style={[styles.segmentItem, tab === 'doctor' && styles.segmentItemActive]}
            activeOpacity={0.85}
            onPress={() => setTab('doctor')}
          >
            <StethoscopeIcon size={16} color={tab === 'doctor' ? NAVY : '#64748B'} />
            <Text style={[styles.segmentText, tab === 'doctor' && styles.segmentTextActive]}>
              Bác sĩ
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segmentItem, tab === 'specialty' && styles.segmentItemActive]}
            activeOpacity={0.85}
            onPress={() => setTab('specialty')}
          >
            <BriefcaseMedicalIcon size={16} color={tab === 'specialty' ? NAVY : '#64748B'} />
            <Text style={[styles.segmentText, tab === 'specialty' && styles.segmentTextActive]}>
              Chuyên khoa
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {tab === 'doctor' ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipScroll}
            >
              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.chip, isAllActive && styles.chipActive]}
                onPress={() => {
                  setSpecialtyId(null);
                  setOnlyToday(false);
                }}
              >
                {isAllActive ? <CheckIcon /> : null}
                <Text style={[styles.chipText, isAllActive && styles.chipTextActive]}>Tất cả</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.chip, onlyToday && styles.chipActive]}
                onPress={() => setOnlyToday((prev) => !prev)}
              >
                {onlyToday ? <CheckIcon /> : <View style={styles.liveDot} />}
                <Text style={[styles.chipText, onlyToday && styles.chipTextActive]}>Hôm nay</Text>
              </TouchableOpacity>

              {specialtyItems.map((item) => {
                const active = specialtyId === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.85}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSpecialtyId((prev) => (prev === item.id ? null : item.id))}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {specialtiesError ? <Text style={styles.errorText}>{specialtiesError}</Text> : null}

            <View style={styles.doctorList}>
              {isLoadingDoctors ? (
                <View style={styles.stateContainer}>
                  <ActivityIndicator color={NAVY} />
                </View>
              ) : doctorsError ? (
                <Text style={styles.errorText}>{doctorsError}</Text>
              ) : visibleDoctors.length === 0 ? (
                <Text style={styles.emptyText}>Không tìm thấy bác sĩ phù hợp</Text>
              ) : (
                visibleDoctors.map((doc) => {
                  const isToday = doc.availability === 'today';
                  const hasAvailability = doc.availability !== 'unavailable';
                  return (
                    <TouchableOpacity
                      key={doc.id}
                      style={styles.doctorCard}
                      activeOpacity={0.85}
                      onPress={() => onPressViewDetail?.(doc)}
                    >
                      <View style={styles.avatarWrap}>
                        {doc.avatarUri ? (
                          <Image source={{ uri: doc.avatarUri }} style={styles.avatarImg} />
                        ) : (
                          <StethoscopeIcon size={24} color={NAVY} />
                        )}
                      </View>

                      <View style={styles.doctorMiddle}>
                        <Text style={styles.doctorName} numberOfLines={1}>
                          {doc.name}
                        </Text>
                        <Text style={styles.doctorSub} numberOfLines={1}>
                          {specialtyName(doc.specialtyId)} •{' '}
                          {doc.experienceYears === null
                            ? 'Kinh nghiệm chưa cập nhật'
                            : `${doc.experienceYears} năm KN`}
                        </Text>
                        <View style={styles.metaRow}>
                          <View style={styles.ratingRow}>
                            <StarIcon size={13} color={STAR} fill={STAR} strokeWidth={1.5} />
                            <Text style={styles.ratingText}>
                              {doc.rating === null ? '—' : doc.rating.toFixed(1)}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.availPill,
                              {
                                backgroundColor: !hasAvailability
                                  ? '#F3F6FA'
                                  : isToday
                                    ? GREEN_BG
                                    : BLUE_BG,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.availPillText,
                                {
                                  color: !hasAvailability
                                    ? '#64748B'
                                    : isToday
                                      ? GREEN
                                      : NAVY,
                                },
                              ]}
                            >
                              {isToday
                                ? 'Hôm nay'
                                : hasAvailability
                                  ? 'Ngày mai'
                                  : 'Chưa có lịch'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={styles.bookPill}
                        activeOpacity={0.85}
                        onPress={(e) => {
                          e.stopPropagation();
                          onPressBook?.(doc);
                        }}
                      >
                        <Text style={styles.bookPillText}>Đặt lịch</Text>
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          </>
        ) : (
          <>
            <TouchableOpacity style={styles.aiBanner} activeOpacity={0.85} onPress={onPressAskAI}>
              <View style={styles.aiIcon}>
                <BotIcon size={22} color={NAVY} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.aiTitle}>Chưa rõ triệu chứng cần khám khoa nào?</Text>
                <Text style={styles.aiLink}>Chat AI tư vấn ngay →</Text>
              </View>
            </TouchableOpacity>

            {isLoadingSpecialties ? (
              <View style={styles.stateContainer}>
                <ActivityIndicator color={NAVY} />
              </View>
            ) : specialtiesError ? (
              <Text style={styles.errorText}>{specialtiesError}</Text>
            ) : visibleSpecialties.length === 0 ? (
              <Text style={styles.emptyText}>Không tìm thấy chuyên khoa phù hợp</Text>
            ) : (
              <View style={styles.specialtyGrid}>
                {visibleSpecialties.map((item, index) => {
                  const visual = getSpecialtyVisual(item.name, index);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.85}
                      style={styles.specialtyCard}
                      onPress={() => {
                        setSpecialtyId(item.id);
                        setTab('doctor');
                      }}
                    >
                      <View
                        style={[
                          styles.specialtyIconCircle,
                          { backgroundColor: visual.bg },
                        ]}
                      >
                        <SpecialtyIcon iconKey={visual.iconKey} color={visual.color} />
                      </View>
                      <Text style={styles.specialtyName} numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text style={styles.specialtySub}>{item.sub}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { backgroundColor: '#F6F9FF' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.SURFACE,
  },
  headerSide: { width: 32 },
  headerSideRight: { alignItems: 'flex-end' },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.BOLD,
    fontSize: 17,
    color: '#0F2942',
  },

  topControls: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: COLORS.SURFACE,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EFF7',
    gap: 10,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6F2',
    backgroundColor: '#F8FBFF',
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontFamily: FONTS.REGULAR,
    fontSize: 14,
    color: '#0F2236',
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6F2',
    backgroundColor: '#F8FBFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterButtonActive: {
    borderColor: NAVY,
    backgroundColor: NAVY,
  },

  segment: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    backgroundColor: '#EAF1F8',
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: 9,
  },
  segmentItemActive: { backgroundColor: COLORS.SURFACE },
  segmentText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 13.5, color: '#64748B' },
  segmentTextActive: { fontFamily: FONTS.BOLD, color: NAVY },

  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28 },
  stateContainer: { alignItems: 'center', paddingVertical: 24 },
  errorText: {
    textAlign: 'center',
    paddingVertical: 16,
    fontFamily: FONTS.SEMI_BOLD,
    fontSize: 13,
    color: '#B42318',
  },

  chipScroll: { gap: 8, paddingBottom: 14 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#DCE6F2',
    backgroundColor: COLORS.SURFACE,
  },
  chipActive: { borderColor: NAVY, backgroundColor: NAVY },
  chipText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: GREEN },

  doctorList: { gap: 10 },
  doctorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6EEF8',
    backgroundColor: COLORS.SURFACE,
  },
  avatarWrap: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: '#EBF4FC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  doctorMiddle: { flex: 1, gap: 3 },
  doctorName: { fontFamily: FONTS.BOLD, fontSize: 15, color: '#0F2942' },
  doctorSub: { fontFamily: FONTS.REGULAR, fontSize: 12.5, color: '#64748B' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontFamily: FONTS.BOLD, fontSize: 12.5, color: '#1E293B' },
  availPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  availPillText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11 },
  bookPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9999,
    backgroundColor: NAVY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookPillText: { fontFamily: FONTS.BOLD, fontSize: 12.5, color: '#FFFFFF' },

  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CCE2F8',
    backgroundColor: '#EBF5FF',
  },
  aiIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTitle: { fontFamily: FONTS.BOLD, fontSize: 13.5, lineHeight: 19, color: '#0F2942' },
  aiLink: { marginTop: 2, fontFamily: FONTS.SEMI_BOLD, fontSize: 13, color: NAVY },

  specialtyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  specialtyCard: {
    width: '48%',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6EEF8',
    backgroundColor: COLORS.SURFACE,
    gap: 6,
  },
  specialtyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  specialtyName: { fontFamily: FONTS.BOLD, fontSize: 14.5, color: '#0F2942' },
  specialtySub: { fontFamily: FONTS.REGULAR, fontSize: 12, color: '#64748B' },

  emptyText: {
    textAlign: 'center',
    paddingVertical: 32,
    fontFamily: FONTS.SEMI_BOLD,
    fontSize: 14,
    color: '#64748B',
  },
});