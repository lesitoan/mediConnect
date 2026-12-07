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
import { ReceiptIcon } from '../../components/icons';
import {
  ArrowLeftIcon,
  CalendarIcon,
  DownloadIcon,
  FileTextIcon,
} from '../../components/bookingIcons';
import { COLORS, FONTS } from '../../constants/theme';
import {
  downloadInvoiceImage,
  formatIssuedDate,
  formatIssuedTime,
  getInvoiceOverview,
  getInvoiceStatusLabel,
  type Invoice,
  type InvoiceOverview,
} from '../../services/invoiceService';
import { getApiErrorMessage as getClientErrorMessage } from '../../services/apiClient';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

type InvoiceListScreenProps = {
  onPressBack?: () => void;
  onPressInvoice?: (invoice: Invoice) => void;
};

function formatNumber(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(value);
}

function getStatusStyle(invoice: Invoice) {
  if (invoice.status === 'VOID') return styles.voidPill;
  if (invoice.paymentStatus === 'PAID') return styles.paidPill;
  if (invoice.paymentStatus === 'UNPAID') return styles.pendingPill;
  return styles.otherPill;
}

function getStatusTextStyle(invoice: Invoice) {
  if (invoice.status === 'VOID') return styles.voidText;
  if (invoice.paymentStatus === 'PAID') return styles.paidText;
  if (invoice.paymentStatus === 'UNPAID') return styles.pendingText;
  return styles.otherText;
}

export default function InvoiceListScreen({
  onPressBack,
  onPressInvoice,
}: InvoiceListScreenProps) {
  const [overview, setOverview] = useState<InvoiceOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<{
    invoiceId: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let isActive = true;
    setIsLoading(true);
    setLoadError(null);
    getInvoiceOverview()
      .then((data) => {
        if (isActive) setOverview(data);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setOverview(null);
          setLoadError(getClientErrorMessage(error, 'Không thể tải hóa đơn.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [retryKey]);

  const handleDownload = async (invoice: Invoice) => {
    setDownloadingInvoiceId(invoice.id);
    setDownloadError(null);
    try {
      await downloadInvoiceImage(invoice);
    } catch (error) {
      setDownloadError({
        invoiceId: invoice.id,
        message: getClientErrorMessage(error, 'Không thể tải ảnh hóa đơn.'),
      });
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  const renderInvoice = (invoice: Invoice) => (
    <View key={invoice.id} style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.iconBox}>
          <FileTextIcon size={20} color="#0284C7" strokeWidth={1.8} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.caption}>Mã hóa đơn</Text>
          <Text style={styles.code} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            #{invoice.code}
          </Text>
        </View>
        <View style={[styles.statusPill, getStatusStyle(invoice)]}>
          <Text style={[styles.statusText, getStatusTextStyle(invoice)]}>
            {getInvoiceStatusLabel(invoice)}
          </Text>
        </View>
      </View>

      <View style={styles.infoRow}>
        <View style={styles.infoItem}>
          <View style={styles.infoLabel}>
            <CalendarIcon size={13} color={COLORS.ICON_MUTED} />
            <Text style={styles.caption}>Ngày lập hóa đơn</Text>
          </View>
          <Text style={styles.infoValue}>
            {formatIssuedDate(invoice.issuedAt)} · {formatIssuedTime(invoice.issuedAt)}
          </Text>
        </View>
        <View style={styles.infoItemRight}>
          <Text style={styles.caption}>Tổng tiền</Text>
          <Text style={styles.amount}>{formatNumber(invoice.amount)} ₫</Text>
        </View>
      </View>

      <Text style={styles.chargeCount} numberOfLines={1}>
        {invoice.charges.length > 0
          ? `${invoice.charges.length} khoản phí`
          : 'Chưa có chi tiết khoản phí'}{' '}
        · Lịch hẹn {invoice.appointmentCode}
      </Text>

      {downloadError?.invoiceId === invoice.id ? (
        <Text style={styles.errorText}>{downloadError.message}</Text>
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.button, styles.buttonOutline]}
          activeOpacity={0.85}
          onPress={() => onPressInvoice?.(invoice)}
        >
          <Text style={styles.buttonOutlineText}>Xem chi tiết</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.buttonSolid]}
          activeOpacity={0.85}
          disabled={downloadingInvoiceId !== null}
          onPress={() => { void handleDownload(invoice); }}
        >
          {downloadingInvoiceId === invoice.id ? (
            <ActivityIndicator size="small" color={COLORS.SURFACE} />
          ) : (
            <DownloadIcon size={15} color={COLORS.SURFACE} />
          )}
          <Text style={styles.buttonSolidText}>Tải hóa đơn</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderBody = () => {
    if (isLoading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
        </View>
      );
    }
    if (loadError) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.85}
            onPress={() => setRetryKey((key) => key + 1)}
          >
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!overview) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>Không có dữ liệu hóa đơn.</Text>
        </View>
      );
    }

    return (
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={['#F0F7FF', '#DCEEFF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroIcon}>
            <ReceiptIcon size={27} color={COLORS.PRIMARY} strokeWidth={1.7} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.heroTitle}>Lịch sử hóa đơn</Text>
            <Text style={styles.heroSub}>Các khoản phí theo từng lần khám</Text>
          </View>
        </LinearGradient>

        {overview.invoices.length === 0 ? (
          <Text style={styles.emptyText}>Chưa có hóa đơn nào.</Text>
        ) : (
          overview.invoices.map(renderInvoice)
        )}
      </ScrollView>
    );
  };

  return (
    <LinearGradient
      colors={[COLORS.BACKGROUND_TOP, COLORS.BACKGROUND]}
      locations={[0, 0.45]}
      style={styles.flex}
    >
      <ScreenContainer>
        <View style={styles.header}>
          <TouchableOpacity hitSlop={10} onPress={onPressBack}>
            <ArrowLeftIcon size={24} color={COLORS.PRIMARY} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Hóa đơn</Text>
        </View>
        {renderBody()}
      </ScreenContainer>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  headerTitle: { fontFamily: FONTS.BOLD, fontSize: 20, color: COLORS.PRIMARY },
  content: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    marginBottom: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBE4FA',
  },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: FONTS.BOLD, fontSize: 17, color: COLORS.PRIMARY },
  heroSub: { marginTop: 3, fontFamily: FONTS.REGULAR, fontSize: 12, color: COLORS.TEXT_MUTED },
  card: {
    padding: 14,
    marginBottom: 12,
    borderRadius: 20,
    backgroundColor: COLORS.SURFACE,
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { fontFamily: FONTS.REGULAR, fontSize: 11, color: COLORS.TEXT_MUTED },
  code: { marginTop: 1, fontFamily: FONTS.BOLD, fontSize: 14, color: COLORS.TEXT },
  statusPill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9999 },
  paidPill: { backgroundColor: '#DCFCE7' },
  pendingPill: { backgroundColor: '#FEF3C7' },
  otherPill: { backgroundColor: '#EDE9FE' },
  voidPill: { backgroundColor: '#FEE2E2' },
  statusText: { fontFamily: FONTS.BOLD, fontSize: 10 },
  paidText: { color: '#15803D' },
  pendingText: { color: '#B45309' },
  otherText: { color: '#6D28D9' },
  voidText: { color: '#B42318' },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.BORDER,
  },
  infoItem: { flex: 1 },
  infoItemRight: { alignItems: 'flex-end' },
  infoLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  infoValue: { marginTop: 3, fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.TEXT },
  amount: { marginTop: 1, fontFamily: FONTS.EXTRA_BOLD, fontSize: 18, color: '#005B8D' },
  chargeCount: { marginTop: 10, fontFamily: FONTS.REGULAR, fontSize: 11, color: COLORS.TEXT_MUTED },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  button: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
  },
  buttonOutline: { borderWidth: 1, borderColor: COLORS.BORDER, backgroundColor: COLORS.PRIMARY_TINT },
  buttonSolid: { backgroundColor: COLORS.PRIMARY },
  buttonOutlineText: { fontFamily: FONTS.BOLD, fontSize: 12, color: COLORS.PRIMARY },
  buttonSolidText: { fontFamily: FONTS.BOLD, fontSize: 12, color: COLORS.SURFACE },
  emptyText: { marginTop: 16, textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 13, color: COLORS.TEXT_MUTED },
  errorText: { marginTop: 10, fontFamily: FONTS.REGULAR, fontSize: 11, color: '#B42318' },
  retryButton: { marginTop: 12, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: COLORS.PRIMARY },
  retryButtonText: { fontFamily: FONTS.BOLD, fontSize: 13, color: COLORS.SURFACE },
});