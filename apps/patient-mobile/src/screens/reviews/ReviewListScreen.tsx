import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ArrowLeftIcon,
  CalendarIcon,
  StarIcon,
  StethoscopeIcon,
} from '../../components/icons';
import { COLORS, FONTS } from '../../constants/theme';
import { getApiErrorMessage } from '../../services/apiClient';
import {
  getReviewDetail,
  getReviewVisits,
  type ReviewRecord,
  type ReviewVisit,
  type ReviewVisitContext,
} from '../../services/reviewsService';

const Text = (props: TextProps) => <RNText allowFontScaling={false} {...props} />;

type ReviewMode = 'CREATE' | 'EDIT' | 'VIEW';

type ReviewListScreenProps = {
  onPressBack?: () => void;
  onSelectVisit?: (
    visit: ReviewVisitContext,
    review: ReviewRecord | null,
    mode: ReviewMode,
  ) => void;
};

function formatStars(value: number): string {
  return `${value}/5 sao`;
}

export default function ReviewListScreen({
  onPressBack,
  onSelectVisit,
}: ReviewListScreenProps) {
  const [visits, setVisits] = useState<ReviewVisit[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'reviewed'>('pending');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [openingConsultationId, setOpeningConsultationId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      setIsLoading(true);
      setErrorMessage(null);
      getReviewVisits()
        .then((items) => {
          if (isActive) setVisits(items);
        })
        .catch((error: unknown) => {
          if (isActive) {
            setVisits([]);
            setErrorMessage(
              getApiErrorMessage(error, 'Không thể tải danh sách đánh giá.'),
            );
          }
        })
        .finally(() => {
          if (isActive) setIsLoading(false);
        });
      return () => {
        isActive = false;
      };
    }, [reloadKey]),
  );

  const pendingVisits = useMemo(
    () => visits.filter((visit) => visit.canReview && !visit.review),
    [visits],
  );
  const reviewedVisits = useMemo(
    () => visits.filter((visit) => visit.review !== null),
    [visits],
  );
  const visibleVisits = activeTab === 'pending' ? pendingVisits : reviewedVisits;

  const openVisit = async (visit: ReviewVisit) => {
    setActionError(null);
    if (!visit.review) {
      onSelectVisit?.(visit, null, 'CREATE');
      return;
    }

    setOpeningConsultationId(visit.consultationId);
    try {
      const review = await getReviewDetail(visit.consultationId);
      if (!review) throw new Error('Không tìm thấy nội dung đánh giá.');
      onSelectVisit?.(
        visit,
        review,
        review.canEdit ? 'EDIT' : 'VIEW',
      );
    } catch (error: unknown) {
      setActionError(
        getApiErrorMessage(error, 'Không thể mở nội dung đánh giá.'),
      );
    } finally {
      setOpeningConsultationId(null);
    }
  };

  const renderVisit = (visit: ReviewVisit) => {
    const review = visit.review;
    const isOpening = openingConsultationId === visit.consultationId;
    return (
      <View key={visit.consultationId} style={styles.visitCard}>
        <View style={styles.visitTopRow}>
          <View style={styles.dateRow}>
            <CalendarIcon size={16} color={COLORS.PRIMARY} />
            <Text style={styles.dateText}>{visit.date}</Text>
          </View>
          <View style={styles.paidTag}>
            <Text style={styles.paidTagText}>Đã thanh toán</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <Text style={styles.specialtyText} numberOfLines={1}>
          {visit.specialtyName}
        </Text>
        <View style={styles.doctorRow}>
          <StethoscopeIcon size={15} color="#64748B" />
          <Text style={styles.doctorText} numberOfLines={1}>
            {visit.doctorName}
          </Text>
        </View>
        {review ? (
          <View style={styles.reviewSummary}>
            <View style={styles.ratingSummary}>
              <StarIcon size={16} color="#F59E0B" fill="#F59E0B" />
              <Text style={styles.ratingText}>
                {formatStars(review.serviceRating)}
              </Text>
            </View>
            <Text style={styles.commentText} numberOfLines={2}>
              {review.comment?.trim() || 'Chưa có nhận xét.'}
            </Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={styles.actionButton}
          activeOpacity={0.85}
          disabled={isOpening}
          onPress={() => void openVisit(visit)}
        >
          {isOpening ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.actionButtonText}>
              {review
                ? review.canEdit
                  ? 'Xem / sửa đánh giá'
                  : 'Xem đánh giá'
                : 'Đánh giá ngay'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <ScreenContainer style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onPressBack} hitSlop={10}>
          <ArrowLeftIcon size={23} color={COLORS.PRIMARY} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Đánh giá dịch vụ</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={['#F0F7FF', '#DCEEFF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.banner}
        >
          <View style={styles.bannerIcon}>
            <StarIcon size={27} color={COLORS.PRIMARY} fill={COLORS.PRIMARY} />
          </View>
          <View style={styles.bannerCopy}>
            <Text style={styles.bannerTitle}>Chia sẻ trải nghiệm khám</Text>
            <Text style={styles.bannerSubtitle}>
              Đánh giá sau khi hoàn tất và thanh toán lượt khám.
            </Text>
          </View>
        </LinearGradient>

        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'pending' && styles.activeTab]}
            onPress={() => setActiveTab('pending')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'pending' && styles.activeTabText,
              ]}
            >
              Chưa đánh giá ({pendingVisits.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'reviewed' && styles.activeTab]}
            onPress={() => setActiveTab('reviewed')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'reviewed' && styles.activeTabText,
              ]}
            >
              Đã đánh giá ({reviewedVisits.length})
            </Text>
          </TouchableOpacity>
        </View>

        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
        {isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color={COLORS.PRIMARY} />
          </View>
        ) : errorMessage ? (
          <View style={styles.stateBox}>
            <Text style={styles.stateText}>{errorMessage}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => setReloadKey((key) => key + 1)}
            >
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </TouchableOpacity>
          </View>
        ) : visibleVisits.length === 0 ? (
          <View style={styles.stateBox}>
            <Text style={styles.stateText}>
              {activeTab === 'pending'
                ? 'Chưa có lượt khám đủ điều kiện đánh giá.'
                : 'Bạn chưa gửi đánh giá nào.'}
            </Text>
          </View>
        ) : (
          visibleVisits.map(renderVisit)
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.BACKGROUND },
  header: {
    minHeight: 54,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E8F0F8',
    backgroundColor: '#FFFFFF',
  },
  headerTitle: {
    flex: 1,
    marginLeft: 14,
    fontFamily: FONTS.BOLD,
    fontSize: 17,
    color: COLORS.PRIMARY,
  },
  headerSpacer: { width: 23 },
  content: { padding: 16, paddingBottom: 28, gap: 14 },
  banner: {
    minHeight: 94,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBE4FA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bannerIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerCopy: { flex: 1, gap: 4 },
  bannerTitle: {
    fontFamily: FONTS.BOLD,
    fontSize: 16,
    color: COLORS.PRIMARY,
  },
  bannerSubtitle: {
    fontFamily: FONTS.REGULAR,
    fontSize: 12,
    lineHeight: 18,
    color: '#52677C',
  },
  tabs: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 999,
    backgroundColor: '#EAF2F9',
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  activeTab: { backgroundColor: '#005B8D' },
  tabText: {
    fontFamily: FONTS.SEMI_BOLD,
    fontSize: 12,
    color: '#52677C',
  },
  activeTabText: { color: '#FFFFFF' },
  visitCard: {
    padding: 15,
    borderWidth: 1,
    borderColor: '#DCEEFF',
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    gap: 9,
  },
  visitTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: {
    fontFamily: FONTS.BOLD,
    fontSize: 14,
    color: '#173B5E',
  },
  paidTag: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
  },
  paidTagText: {
    fontFamily: FONTS.SEMI_BOLD,
    fontSize: 11,
    color: '#15803D',
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#DCE6F0' },
  specialtyText: {
    fontFamily: FONTS.BOLD,
    fontSize: 15,
    color: '#173B5E',
  },
  doctorRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  doctorText: {
    flex: 1,
    fontFamily: FONTS.REGULAR,
    fontSize: 13,
    color: '#536579',
  },
  reviewSummary: { gap: 5, marginTop: 2 },
  ratingSummary: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingText: {
    fontFamily: FONTS.SEMI_BOLD,
    fontSize: 12,
    color: '#A16207',
  },
  commentText: {
    fontFamily: FONTS.REGULAR,
    fontSize: 13,
    lineHeight: 19,
    color: '#536579',
  },
  actionButton: {
    minHeight: 42,
    marginTop: 3,
    borderRadius: 12,
    backgroundColor: '#005B8D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    fontFamily: FONTS.BOLD,
    fontSize: 13,
    color: '#FFFFFF',
  },
  stateBox: {
    minHeight: 126,
    padding: 20,
    borderWidth: 1,
    borderColor: '#DCEEFF',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  stateText: {
    textAlign: 'center',
    fontFamily: FONTS.REGULAR,
    fontSize: 14,
    lineHeight: 21,
    color: '#536579',
  },
  errorText: {
    fontFamily: FONTS.REGULAR,
    fontSize: 13,
    lineHeight: 19,
    color: '#B42318',
  },
  retryButton: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#005B8D',
  },
  retryButtonText: {
    fontFamily: FONTS.SEMI_BOLD,
    fontSize: 13,
    color: '#FFFFFF',
  },
});
