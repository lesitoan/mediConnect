import { useEffect, useState, type ReactNode } from 'react';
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
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenContainer from '../../components/ScreenContainer';
import { PhoneIcon, UserIcon } from '../../components/icons';
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  LockIcon,
} from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import { getApiErrorMessage } from '../../services/apiClient';
import {
  getPersonalInfo,
  updatePersonalInfo,
  type AccountProfile,
  type AccountGender,
} from '../../services/accountService';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

const SCREEN_PADDING = 16;
const NAVY = '#12395C';
const FIELD_BACKGROUND = '#EEF3F8';
const BACKGROUND_GRADIENT = ['#E3EFFB', COLORS.BACKGROUND] as const;
const BIRTH_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;

const GENDER_OPTIONS: { value: AccountGender; label: string }[] = [
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
];

const maskPhone = (phone: string) =>
  phone.length >= 7 ? `${phone.slice(0, 3)}****${phone.slice(-3)}` : phone;

const formatBirthDateInput = (raw: string) => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/');
};

const formatBirthDateForInput = (value: string | null) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
};

const formatBirthDateForApi = (value: string) => {
  const match = BIRTH_DATE_PATTERN.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
};

const isValidBirthDate = (value: string) => {
  const match = BIRTH_DATE_PATTERN.exec(value);
  if (!match) return false;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  const isRealDate =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isRealDate && year >= 1900 && date <= new Date();
};

const parseGender = (value?: AccountGender | null): AccountGender | '' =>
  value === 'MALE' || value === 'FEMALE' || value === 'OTHER' ? value : '';

type FieldProps = {
  label: string;
  error?: string;
  labelAdornment?: ReactNode;
  style?: object;
  children: ReactNode;
};

function Field({ label, error, labelAdornment, style, children }: FieldProps) {
  return (
    <View style={[styles.field, style]}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {labelAdornment}
      </View>
      {children}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

type PersonalInfoScreenProps = {
  onPressBack?: () => void;
};

export default function PersonalInfoScreen({ onPressBack }: PersonalInfoScreenProps) {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [nationalId, setNationalId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<AccountGender | ''>('');
  const [address, setAddress] = useState('');
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [isGenderSheetOpen, setIsGenderSheetOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [requestSuccess, setRequestSuccess] = useState('');

  useEffect(() => {
    let isActive = true;
    getPersonalInfo()
      .then((data) => {
        if (!isActive) return;
        setProfile(data);
        setNationalId(data.patientProfile.nationalId ?? '');
        setDateOfBirth(formatBirthDateForInput(data.patientProfile.dateOfBirth));
        setGender(parseGender(data.patientProfile.gender));
        setAddress(data.patientProfile.address ?? '');
      })
      .catch((error: unknown) => {
        if (isActive) {
          setRequestError(getApiErrorMessage(error, 'Không thể tải thông tin cá nhân.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, []);

  const clearError = (key: string) => setErrors((previous) => ({ ...previous, [key]: undefined }));

  const validate = () => {
    const nextErrors: Partial<Record<string, string>> = {};
    if (nationalId.trim() && !/^\d{12}$/.test(nationalId.trim())) {
      nextErrors.nationalId = 'Số căn cước phải gồm đúng 12 chữ số';
    }
    if (dateOfBirth && !isValidBirthDate(dateOfBirth)) {
      nextErrors.dateOfBirth = 'Ngày sinh không hợp lệ';
    }
    if (address.length > 1000) nextErrors.address = 'Địa chỉ tối đa 1000 ký tự';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (isSubmitting || !validate()) return;
    try {
      setIsSubmitting(true);
      setRequestError('');
      setRequestSuccess('');
      const updatedProfile = await updatePersonalInfo({
        nationalId: nationalId.trim() || null,
        dateOfBirth: dateOfBirth ? formatBirthDateForApi(dateOfBirth) : null,
        gender: gender || null,
        address: address.trim() || null,
      });
      setProfile((current) =>
        current ? { ...current, patientProfile: updatedProfile } : current,
      );
      setRequestSuccess('Thông tin cá nhân đã được cập nhật.');
    } catch (error: unknown) {
      setRequestError(
        getApiErrorMessage(error, 'Không thể cập nhật thông tin cá nhân.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderInput = (
    key: string,
    value: string,
    onChangeText: (text: string) => void,
    props: Pick<
      TextInputProps,
      'placeholder' | 'keyboardType' | 'autoCapitalize' | 'maxLength'
    >,
    adornment?: ReactNode,
  ) => (
    <View style={[styles.inputBox, !!errors[key] && styles.inputBoxError]}>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={(text) => {
          onChangeText(text);
          clearError(key);
        }}
        placeholderTextColor={COLORS.PLACEHOLDER}
        {...props}
      />
      {adornment}
    </View>
  );

  const selectedGenderLabel = GENDER_OPTIONS.find((option) => option.value === gender)?.label;

  const renderForm = () => {
    if (isLoading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
        </View>
      );
    }
    if (!profile) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>
            {requestError || 'Chưa có hồ sơ khám bệnh.'}
          </Text>
        </View>
      );
    }
    return (
      <ScrollView
        contentContainerStyle={styles.formContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!!requestError && <Text style={styles.errorText}>{requestError}</Text>}
        {!!requestSuccess && <Text style={styles.successText}>{requestSuccess}</Text>}

        <View style={styles.sectionHeader}>
          <View style={styles.sectionBar} />
          <Text style={styles.sectionTitle}>Thông tin tài khoản</Text>
        </View>

        <Field
          label="Số điện thoại"
          labelAdornment={<LockIcon size={14} color={COLORS.ICON_MUTED} />}
        >
          <View style={[styles.inputBox, styles.inputBoxLocked]}>
            <Text style={styles.lockedText}>
              {profile.phone ? maskPhone(profile.phone) : 'Chưa cập nhật'}
            </Text>
          </View>
        </Field>

        <Field label="Họ và tên">
          <View style={[styles.inputBox, styles.inputBoxLocked]}>
            <Text style={styles.lockedText}>{profile.name}</Text>
          </View>
        </Field>

        <Field label="Email">
          <View style={[styles.inputBox, styles.inputBoxLocked]}>
            <Text style={styles.lockedText}>{profile.email ?? 'Chưa cập nhật'}</Text>
          </View>
        </Field>

        <Field label="CCCD / số định danh" error={errors.nationalId}>
          {renderInput(
            'nationalId',
            nationalId,
            setNationalId,
            {
              placeholder: 'Nhập 12 chữ số',
              keyboardType: 'number-pad',
              maxLength: 12,
            },
          )}
        </Field>

        <View style={styles.row}>
          <Field label="Ngày sinh" error={errors.dateOfBirth} style={styles.flex}>
            {renderInput(
              'dateOfBirth',
              dateOfBirth,
              (text) => setDateOfBirth(formatBirthDateInput(text)),
              { placeholder: 'DD/MM/YYYY', keyboardType: 'number-pad' },
              <CalendarIcon size={18} color={COLORS.PRIMARY_LIGHT} />,
            )}
          </Field>

          <Field label="Giới tính" error={errors.gender} style={styles.flex}>
            <TouchableOpacity
              style={[styles.inputBox, !!errors.gender && styles.inputBoxError]}
              activeOpacity={0.8}
              onPress={() => setIsGenderSheetOpen(true)}
            >
              <Text style={[styles.input, styles.selectText, !gender && styles.placeholderText]}>
                {selectedGenderLabel ?? 'Chọn'}
              </Text>
              <ChevronDownIcon size={18} color={COLORS.PRIMARY_LIGHT} />
            </TouchableOpacity>
          </Field>
        </View>

        <Field label="Địa chỉ" error={errors.address}>
          {renderInput('address', address, setAddress, {
            placeholder: 'Nhập địa chỉ',
            autoCapitalize: 'sentences',
            maxLength: 1000,
          })}
        </Field>
      </ScrollView>
    );
  };

  return (
    <LinearGradient colors={BACKGROUND_GRADIENT} locations={[0, 0.35]} style={styles.flex}>
      <ScreenContainer style={styles.screen}>
        <View style={styles.header}>
          <TouchableOpacity hitSlop={10} onPress={onPressBack}>
            <ArrowLeftIcon size={24} color={COLORS.PRIMARY_LIGHT} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Thông tin cá nhân</Text>
        </View>

        {profile && (
          <View style={styles.summary}>
            <View style={styles.summaryAvatar}>
              <UserIcon size={30} color={COLORS.SURFACE} strokeWidth={1.8} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.summaryName} numberOfLines={1}>
                {profile.name.toUpperCase()}
              </Text>
              <View style={styles.phoneChip}>
                <PhoneIcon size={12} color={COLORS.PRIMARY_LIGHT} />
                <Text style={styles.phoneChipText}>
                  {profile.phone ? maskPhone(profile.phone) : 'Chưa cập nhật'}
                </Text>
              </View>
            </View>
          </View>
        )}

        <KeyboardAvoidingView
          style={styles.sheet}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {renderForm()}

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <TouchableOpacity
              style={[styles.submitButton, (isSubmitting || !profile) && styles.submitDisabled]}
              activeOpacity={0.85}
              disabled={isSubmitting || !profile}
              onPress={handleSubmit}
            >
              {isSubmitting ? (
                <ActivityIndicator color={COLORS.SURFACE} />
              ) : (
                <Text style={styles.submitText}>Cập nhật thông tin</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </ScreenContainer>

      <Modal
        visible={isGenderSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsGenderSheetOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsGenderSheetOpen(false)} />
          <View style={[styles.genderSheet, { paddingBottom: insets.bottom + 12 }]}>
            <Text style={styles.genderTitle}>Chọn giới tính</Text>
            {GENDER_OPTIONS.map((option) => {
              const isSelected = option.value === gender;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={styles.genderOption}
                  activeOpacity={0.8}
                  onPress={() => {
                    setGender(option.value);
                    clearError('gender');
                    setIsGenderSheetOpen(false);
                  }}
                >
                  <Text style={[styles.genderLabel, isSelected && { color: COLORS.PRIMARY_LIGHT }]}>
                    {option.label}
                  </Text>
                  {isSelected && <CheckIcon size={18} color={COLORS.PRIMARY_LIGHT} strokeWidth={3} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { paddingBottom: 0 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontFamily: FONTS.REGULAR, fontSize: 13, color: COLORS.TEXT_MUTED },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: SCREEN_PADDING,
    paddingVertical: 10,
  },
  headerTitle: { fontFamily: FONTS.BOLD, fontSize: 18, color: COLORS.PRIMARY },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: SCREEN_PADDING,
    marginBottom: 16,
    padding: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
  },
  summaryAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.PRIMARY_LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryName: { fontFamily: FONTS.BOLD, fontSize: 16, color: NAVY },
  phoneChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    backgroundColor: '#DCEBFA',
  },
  phoneChipText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.PRIMARY_LIGHT },
  sheet: {
    flex: 1,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    backgroundColor: COLORS.SURFACE,
  },
  formContent: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 24 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  sectionBar: { width: 4, height: 20, borderRadius: 2, backgroundColor: COLORS.PRIMARY_LIGHT },
  sectionTitle: { fontFamily: FONTS.BOLD, fontSize: 17, color: NAVY },
  field: { marginBottom: 16 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.TEXT_MUTED },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 50,
    marginTop: 8,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: FIELD_BACKGROUND,
  },
  inputBoxError: { borderColor: COLORS.DANGER },
  inputBoxLocked: { backgroundColor: '#E8EEF5' },
  lockedText: { fontFamily: FONTS.REGULAR, fontSize: 14, color: COLORS.TEXT_MUTED },
  input: { flex: 1, height: 50, fontFamily: FONTS.SEMI_BOLD, fontSize: 14, color: NAVY },
  selectText: { lineHeight: 50 },
  placeholderText: { color: COLORS.PLACEHOLDER },
  errorText: { marginTop: 4, fontFamily: FONTS.REGULAR, fontSize: 12, color: COLORS.DANGER },
  successText: { marginBottom: 12, fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: '#2EAD6B' },
  row: { flexDirection: 'row', gap: 12 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: COLORS.SURFACE,
  },
  submitButton: {
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitDisabled: { opacity: 0.6 },
  submitText: { fontFamily: FONTS.BOLD, fontSize: 15, color: COLORS.SURFACE },
  modalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(19, 29, 37, 0.4)' },
  genderSheet: {
    paddingTop: 16,
    paddingHorizontal: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: COLORS.SURFACE,
  },
  genderTitle: { marginBottom: 8, fontFamily: FONTS.BOLD, fontSize: 16, color: COLORS.TEXT },
  genderOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER,
  },
  genderLabel: { fontFamily: FONTS.BOLD, fontSize: 14, color: COLORS.TEXT },
});