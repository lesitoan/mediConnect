import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ArrowLeftIcon,
  CalendarIcon,
  ChevronRightIcon,
  FlaskIcon,
  SPECIALTY_ICONS,
} from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import { getVisits, type Visit } from '../../services/healthRecordService';
import { getApiErrorMessage } from '../../services/apiClient';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

type VisitHistoryScreenProps = {
  onPressBack?: () => void;
  onPressLabResults?: (consultationId: string) => void;
};

export default function VisitHistoryScreen({
  onPressBack,
  onPressLabResults,
}: VisitHistoryScreenProps) {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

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
          setErrorMessage(getApiErrorMessage(error, 'Không thể tải lịch sử khám.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => { isActive = false; };
  }, [retryKey]);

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
            Lịch sử khám & Chẩn đoán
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
          ) : visits.length === 0 ? (
            <Text style={styles.stateText}>Chưa có lượt khám hoàn tất.</Text>
          ) : visits.map((visit) => (
            <View key={visit.id} style={styles.card}>
              <View style={styles.visitHeading}>
                <View style={styles.calendarIcon}>
                  <CalendarIcon size={22} color={COLORS.PRIMARY} />
                </View>
                <View style={styles.visitHeadingText}>
                  <Text style={styles.date}>{visit.date}</Text>
                  <Text style={styles.specialty} numberOfLines={1}>{visit.department}</Text>
                </View>
              </View>
              <View style={styles.separator} />
              <View style={styles.diagnosisRow}>
                <View style={styles.stethoscope}>
                  <StethoscopeIcon size={30} color={COLORS.PRIMARY_LIGHT} />
                </View>
                <View style={styles.diagnosisText}>
                  <Text style={styles.diagnosisLabel}>Chẩn đoán</Text>
                  <Text style={styles.diagnosis}>{visit.diagnosis}</Text>
                </View>
              </View>
              {visit.labResults.length > 0 ? (
                <TouchableOpacity
                  style={styles.resultsButton}
                  activeOpacity={0.85}
                  onPress={() => onPressLabResults?.(visit.id)}
                >
                  <FlaskIcon size={19} color={COLORS.PRIMARY_LIGHT} />
                  <Text style={styles.resultsButtonText}>Xem kết quả cận lâm sàng</Text>
                  <ChevronRightIcon size={19} color={COLORS.PRIMARY_LIGHT} />
                </TouchableOpacity>
              ) : null}
            </View>
          ))}
        </ScrollView>
      </ScreenContainer>
    </LinearGradient>
  );
}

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

  card: {
    marginBottom: 14,
    padding: 14,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#E1ECF8',
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  visitHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  calendarIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: '#E6F1FC' },
  visitHeadingText: { flex: 1 },
  date: { fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.PRIMARY },
  specialty: { marginTop: 3, fontFamily: FONTS.BOLD, fontSize: 16, color: COLORS.TEXT },
  separator: { height: 1, marginVertical: 12, backgroundColor: '#EAF0F6' },

  diagnosisRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  stethoscope: { width: 46, alignItems: 'center' },
  diagnosisText: { flex: 1 },
  diagnosisLabel: { fontFamily: FONTS.REGULAR, fontSize: 14, color: COLORS.TEXT_MUTED },
  diagnosis: { marginTop: 3, fontFamily: FONTS.SEMI_BOLD, fontSize: 15, lineHeight: 21, color: COLORS.TEXT },

  resultsButton: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingHorizontal: 16,
    borderRadius: 9999,
    backgroundColor: '#E3EEFC',
  },
  resultsButtonText: { flex: 1, fontFamily: FONTS.SEMI_BOLD, fontSize: 14, color: COLORS.PRIMARY_LIGHT },
});