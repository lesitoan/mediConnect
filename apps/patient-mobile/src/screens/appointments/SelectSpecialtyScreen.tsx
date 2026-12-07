import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type TextProps,
} from 'react-native';
import BookingStepper from '../../components/BookingStepper';
import ScreenContainer from '../../components/ScreenContainer';
import ScreenHeader from '../../components/ScreenHeader';
import { UserIcon } from '../../components/icons';
import { BadgeCheckIcon, SearchIcon, SPECIALTY_ICONS } from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import { getApiErrorMessage } from '../../services/apiClient';
import { getSearchDoctors } from '../../services/doctorSearchService';
import { getBookingProfiles, type Profile } from '../../services/profileService';
import type { Doctor } from '../../services/scheduleService';
import {
  getSpecialtyCatalog,
  type Specialty,
  type SpecialtyCatalog,
} from '../../services/specialtyService';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

const BOOKING_STEPS = ['Chọn khoa & bác sĩ', 'Chọn ngày & giờ', 'Xác nhận'];
const SCREEN_PADDING = 16;
const GRID_COLUMNS = 4;
const GRID_GAP = 10;
const MUTED_TEXT = '#8A96A8';

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();

export type SpecialtySelection = {
  profile: Profile;
  specialty: Specialty;
  doctor: Doctor;
};

type SelectSpecialtyScreenProps = {
  initialSpecialtyId?: string;
  preferredDoctorId?: string;
  onPressBack?: () => void;
  onPressHome?: () => void;
  onSelectDoctor?: (selection: SpecialtySelection) => void;
};

export default function SelectSpecialtyScreen({
  initialSpecialtyId,
  preferredDoctorId,
  onPressBack,
  onPressHome,
  onSelectDoctor,
}: SelectSpecialtyScreenProps) {
  const { width } = useWindowDimensions();
  const [catalog, setCatalog] = useState<SpecialtyCatalog | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState<string | null>(
    initialSpecialtyId ?? null,
  );
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false);
  const [doctorsError, setDoctorsError] = useState<string | null>(null);
  const [doctorsRetryKey, setDoctorsRetryKey] = useState(0);

  useEffect(() => {
    let isActive = true;
    setIsLoading(true);
    setErrorMessage(null);
    Promise.all([getSpecialtyCatalog(), getBookingProfiles()])
      .then(([specialtyCatalog, profiles]) => {
        if (!isActive) return;
        const currentProfile = profiles.find((item) => item.isSelf);
        if (!currentProfile) {
          throw new Error('Không tìm thấy hồ sơ bệnh nhân đang đăng nhập.');
        }
        setCatalog(specialtyCatalog);
        setProfile(currentProfile);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setErrorMessage(
            getApiErrorMessage(error, 'Không thể tải thông tin đặt khám.'),
          );
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [reloadKey]);

  const query = normalizeText(searchText.trim());
  const visibleSpecialties = useMemo(() => {
    const specialties = catalog?.popular ?? [];
    if (!query) return specialties;
    return specialties.filter((specialty) =>
      normalizeText(specialty.name).includes(query),
    );
  }, [catalog, query]);
  const selectedSpecialty = catalog?.popular.find(
    (item) => item.id === selectedSpecialtyId,
  );

  useEffect(() => {
    if (!selectedSpecialty) {
      setDoctors([]);
      setDoctorsError(null);
      setIsLoadingDoctors(false);
      return undefined;
    }

    const controller = new AbortController();
    setDoctors([]);
    setDoctorsError(null);
    setIsLoadingDoctors(true);
    getSearchDoctors('', selectedSpecialty.id, [], controller.signal)
      .then((results) => {
        if (controller.signal.aborted) return;
        setDoctors(
          results.map((item) => {
            const titlePrefix = `${item.degree} `;
            const fullName = item.name.startsWith(titlePrefix)
              ? item.name.slice(titlePrefix.length)
              : item.name;
            const availabilityLabel =
              item.availability === 'today'
                ? 'Có lịch hôm nay'
                : item.availability === 'tomorrow'
                  ? 'Có lịch ngày mai'
                  : 'Xem lịch trống';
            return {
              id: item.id,
              fullName: fullName || item.name,
              academicTitle: item.degree,
              position: availabilityLabel,
              photoUrl: item.avatarUri,
            };
          }),
        );
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setDoctorsError(
            getApiErrorMessage(error, 'Không thể tải danh sách bác sĩ.'),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingDoctors(false);
      });

    return () => controller.abort();
  }, [selectedSpecialty, doctorsRetryKey]);

  const itemWidth =
    (width - SCREEN_PADDING * 2 - GRID_GAP * (GRID_COLUMNS - 1)) /
    GRID_COLUMNS;

  const handleSelectDoctor = (doctor: Doctor) => {
    if (profile && selectedSpecialty) {
      onSelectDoctor?.({ profile, specialty: selectedSpecialty, doctor });
    }
  };

  const renderBody = () => {
    if (isLoading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
        </View>
      );
    }

    if (errorMessage) {
      return (
        <View style={styles.centered}>
          <Text style={styles.noticeText}>{errorMessage}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.8}
            onPress={() => setReloadKey((value) => value + 1)}
          >
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {profile ? (
          <View style={styles.profileBar}>
            <View style={styles.profileAvatar}>
              <UserIcon size={20} color={COLORS.PRIMARY_LIGHT} strokeWidth={1.8} />
            </View>
            <Text style={styles.profileName} numberOfLines={1}>
              {profile.fullName.toUpperCase()}
            </Text>
          </View>
        ) : null}

        <View style={styles.searchRow}>
          <SearchIcon size={18} color={COLORS.ICON_MUTED} />
          <TextInput
            style={styles.searchInput}
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Tìm chuyên khoa..."
            placeholderTextColor={COLORS.PLACEHOLDER}
          />
        </View>

        <View style={styles.sectionHeader}>
          <BadgeCheckIcon size={20} color={COLORS.PRIMARY_LIGHT} />
          <Text style={styles.sectionTitle}>Chọn chuyên khoa</Text>
          <View style={styles.flex} />
          <Text style={styles.sectionLink}>Tổng số {catalog?.totalCount ?? 0}</Text>
        </View>

        {visibleSpecialties.length === 0 ? (
          <Text style={styles.noticeText}>
            {query ? 'Không tìm thấy chuyên khoa phù hợp.' : 'Chưa có chuyên khoa để đặt khám.'}
          </Text>
        ) : (
          <View style={styles.grid}>
            {visibleSpecialties.map((specialty) => {
              const isSelected = specialty.id === selectedSpecialtyId;
              const Icon = SPECIALTY_ICONS[specialty.iconKey];
              return (
                <TouchableOpacity
                  key={specialty.id}
                  style={[
                    styles.gridItem,
                    { width: itemWidth },
                    isSelected && styles.gridItemSelected,
                  ]}
                  activeOpacity={0.85}
                  onPress={() => setSelectedSpecialtyId(specialty.id)}
                >
                  <View style={[styles.gridIcon, isSelected && styles.gridIconSelected]}>
                    <Icon size={20} color={COLORS.PRIMARY_LIGHT} strokeWidth={1.8} />
                  </View>
                  <Text style={styles.gridName} numberOfLines={1}>
                    {specialty.name}
                  </Text>
                  {specialty.doctorCount ? (
                    <Text style={styles.gridCount} numberOfLines={1}>
                      {specialty.doctorCount} bác sĩ
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {selectedSpecialty ? (
          <View style={styles.doctorSection}>
            <View style={styles.doctorSectionHeader}>
              <UserIcon size={19} color={COLORS.PRIMARY} />
              <Text style={styles.sectionTitle}>Bác sĩ {selectedSpecialty.name}</Text>
            </View>
            {isLoadingDoctors ? (
              <View style={styles.doctorsLoading}>
                <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
              </View>
            ) : doctorsError ? (
              <View style={styles.doctorsError}>
                <Text style={styles.noticeText}>{doctorsError}</Text>
                <TouchableOpacity
                  style={styles.retryButton}
                  activeOpacity={0.8}
                  onPress={() => setDoctorsRetryKey((value) => value + 1)}
                >
                  <Text style={styles.retryText}>Thử lại</Text>
                </TouchableOpacity>
              </View>
            ) : doctors.length === 0 ? (
              <Text style={styles.noticeText}>
                Hiện chưa có bác sĩ thuộc chuyên khoa này.
              </Text>
            ) : (
              doctors.map((doctor) => (
                <TouchableOpacity
                  key={doctor.id}
                  style={[
                    styles.doctorCard,
                    doctor.id === preferredDoctorId && styles.doctorCardPreferred,
                  ]}
                  activeOpacity={0.85}
                  onPress={() => handleSelectDoctor(doctor)}
                >
                  {doctor.photoUrl ? (
                    <Image source={{ uri: doctor.photoUrl }} style={styles.doctorPhoto} />
                  ) : (
                    <View style={[styles.doctorPhoto, styles.doctorPhotoPlaceholder]}>
                      <UserIcon size={30} color={COLORS.PRIMARY_LIGHT} strokeWidth={1.6} />
                    </View>
                  )}
                  <View style={styles.doctorDetails}>
                    <Text style={styles.doctorName} numberOfLines={2}>
                      {doctor.academicTitle ? `${doctor.academicTitle} ` : ''}
                      {doctor.fullName}
                    </Text>
                    <Text style={styles.doctorMeta} numberOfLines={1}>
                      {doctor.position}
                    </Text>
                    <Text style={styles.doctorAction}>Chọn bác sĩ</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer style={styles.screen}>
      <ScreenHeader title="Đặt khám" onPressBack={onPressBack} onPressHome={onPressHome} />
      <BookingStepper steps={BOOKING_STEPS} currentIndex={0} />
      {renderBody()}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.BACKGROUND, paddingBottom: 0 },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  retryButton: { marginTop: 16, paddingHorizontal: 16, paddingVertical: 8 },
  retryText: { fontFamily: FONTS.BOLD, fontSize: 14, color: COLORS.PRIMARY_LIGHT },
  content: { paddingHorizontal: SCREEN_PADDING, paddingTop: 16, paddingBottom: 24 },
  profileBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 16,
    backgroundColor: '#E6F0FA',
  },
  profileAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: { flexShrink: 1, fontFamily: FONTS.BOLD, fontSize: 12, color: COLORS.TEXT },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    marginTop: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    backgroundColor: COLORS.SURFACE,
  },
  searchInput: { flex: 1, height: 46, fontFamily: FONTS.REGULAR, fontSize: 13, color: COLORS.TEXT },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, marginBottom: 12 },
  sectionTitle: { fontFamily: FONTS.BOLD, fontSize: 15, color: COLORS.TEXT },
  sectionLink: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.PRIMARY_LIGHT },
  noticeText: {
    marginTop: 16,
    textAlign: 'center',
    fontFamily: FONTS.REGULAR,
    fontSize: 13,
    lineHeight: 19,
    color: MUTED_TEXT,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  gridItem: {
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: COLORS.SURFACE,
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  gridItemSelected: { borderColor: COLORS.PRIMARY_LIGHT },
  gridIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.PRIMARY_TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridIconSelected: { backgroundColor: '#D2E6F8' },
  gridName: {
    marginTop: 8,
    maxWidth: '100%',
    fontFamily: FONTS.BOLD,
    fontSize: 11,
    color: COLORS.TEXT,
  },
  gridCount: { marginTop: 2, fontFamily: FONTS.REGULAR, fontSize: 9, color: MUTED_TEXT },
  doctorSection: { marginTop: 8, paddingBottom: 12 },
  doctorSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  doctorsLoading: { minHeight: 100, alignItems: 'center', justifyContent: 'center' },
  doctorsError: { alignItems: 'center' },
  doctorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    backgroundColor: COLORS.SURFACE,
  },
  doctorCardPreferred: { borderColor: COLORS.PRIMARY_LIGHT },
  doctorPhoto: { width: 58, height: 58, borderRadius: 14 },
  doctorPhotoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.PRIMARY_TINT,
  },
  doctorDetails: { flex: 1 },
  doctorName: { fontFamily: FONTS.BOLD, fontSize: 13, lineHeight: 19, color: COLORS.PRIMARY },
  doctorMeta: { marginTop: 3, fontFamily: FONTS.REGULAR, fontSize: 11, color: MUTED_TEXT },
  doctorAction: {
    alignSelf: 'flex-start',
    marginTop: 8,
    overflow: 'hidden',
    borderRadius: 9,
    backgroundColor: COLORS.PRIMARY,
    paddingHorizontal: 11,
    paddingVertical: 5,
    fontFamily: FONTS.SEMI_BOLD,
    fontSize: 11,
    color: COLORS.SURFACE,
  },
});
