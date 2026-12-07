import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text as RNText,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenContainer from '../../components/ScreenContainer';
import {
  ArrowLeftIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  FlaskIcon,
  InfoIcon,
  ScanIcon,
} from '../../components/bookingIcons';
import { HeartPulseIcon } from '../../components/icons';
import { COLORS, FONTS } from '../../constants/theme';
import {
  fetchDiagnosticImage,
  getVisits,
  type DiagnosticImage,
  type Visit,
} from '../../services/healthRecordService';
import { getApiErrorMessage } from '../../services/apiClient';

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

/** Giọt máu – icon cho xét nghiệm máu. */
function DropIcon({ size = 40, color = '#2F8FEA' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5C12 2.5 5.5 9.2 5.5 14a6.5 6.5 0 0013 0C18.5 9.2 12 2.5 12 2.5z"
        fill={color}
      />
      <Path
        d="M8.8 14.6a3.2 3.2 0 002.3 3"
        stroke="#FFFFFF"
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.85}
      />
    </Svg>
  );
}

/** Icon ảnh – nút "Xem hình ảnh chẩn đoán". */
function PictureIcon({ size = 22, color = COLORS.PRIMARY_LIGHT }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={4.5} width={17} height={15} rx={3} stroke={color} strokeWidth={1.8} />
      <Circle cx={9} cy={10} r={1.6} fill={color} />
      <Path d="M4.5 17.5l4.5-4.5 3.2 3 3-3.2 4.3 4.7" stroke={color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

type LabResultsScreenProps = {
  onPressBack?: () => void;
  consultationId?: string;
};

type ResultKind = 'BLOOD' | 'ECG' | 'IMAGING' | 'OTHER';

function getResultKind(name: string): ResultKind {
  const normalized = name
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  if (/dien tam do|dien tim|electrocardiogram|\becg\b|\bekg\b/.test(normalized)) return 'ECG';
  if (
    /mau|huyet hoc|lipid|cholesterol|triglycerid|hemoglobin|hba1c|duong huyet|\bcbc\b|blood/.test(
      normalized,
    )
  ) {
    return 'BLOOD';
  }
  if (
    /sieu am|ultrasound|x-quang|x quang|xray|x-ray|cong huong tu|chup cat lop|hinh anh|mri|(^|[^a-z])ct(?=[\s-]|$)/.test(
      normalized,
    )
  ) {
    return 'IMAGING';
  }
  return 'OTHER';
}

export default function LabResultsScreen({
  onPressBack,
  consultationId,
}: LabResultsScreenProps) {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedImage, setSelectedImage] = useState<DiagnosticImage | null>(null);
  const [selectedImages, setSelectedImages] = useState<DiagnosticImage[]>([]);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [imageUris, setImageUris] = useState<Record<string, string>>({});
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const visibleVisits = useMemo(
    () => (consultationId ? visits.filter((visit) => visit.id === consultationId) : visits),
    [consultationId, visits],
  );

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
          setErrorMessage(getApiErrorMessage(error, 'Không thể tải kết quả cận lâm sàng.'));
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => { isActive = false; };
  }, [retryKey]);

  useEffect(() => {
    let isActive = true;
    const images = visibleVisits.flatMap((visit) =>
      visit.labResults.flatMap((lab) => lab.images),
    );
    setImageUris({});
    setFailedImages([]);
    void Promise.all(
      images.map(async (image) => {
        try {
          const uri = await fetchDiagnosticImage(image);
          if (isActive) {
            setImageUris((current) => ({ ...current, [image.id]: uri }));
          }
        } catch {
          if (isActive) {
            setFailedImages((current) =>
              current.includes(image.id) ? current : [...current, image.id],
            );
          }
        }
      }),
    );
    return () => {
      isActive = false;
    };
  }, [visibleVisits]);

  const renderImage = (image: DiagnosticImage) => {
    if (failedImages.includes(image.id)) {
      return (
        <View style={[styles.imageUnavailable, styles.largeImage]}>
          <Text style={styles.imageUnavailableText}>Không tải được ảnh</Text>
        </View>
      );
    }
    const uri = imageUris[image.id];
    if (!uri) {
      return (
        <View style={[styles.imageLoading, styles.largeImage]}>
          <ActivityIndicator color={COLORS.PRIMARY_LIGHT} />
        </View>
      );
    }
    return (
      <Image
        source={{ uri }}
        resizeMode="contain"
        style={styles.largeImage}
        onError={() => setFailedImages((current) => (current.includes(image.id) ? current : [...current, image.id]))}
      />
    );
  };

  const openImageGallery = (images: DiagnosticImage[]) => {
    setSelectedImages(images);
    setSelectedImage(images[0] ?? null);
    setDownloadError(null);
  };

  const closeGallery = () => {
    setSelectedImage(null);
    setSelectedImages([]);
  };

  const moveGallery = (direction: -1 | 1) => {
    if (!selectedImage || selectedImages.length < 2) return;
    const currentIndex = selectedImages.findIndex((image) => image.id === selectedImage.id);
    const nextIndex = (currentIndex + direction + selectedImages.length) % selectedImages.length;
    const nextImage = selectedImages[nextIndex];
    if (nextImage) setSelectedImage(nextImage);
    setDownloadError(null);
  };

  const downloadSelectedImage = async () => {
    if (!selectedImage) return;
    const uri = imageUris[selectedImage.id];
    if (!uri) {
      setDownloadError(
        failedImages.includes(selectedImage.id)
          ? 'Không tải được ảnh để chia sẻ.'
          : 'Ảnh chưa tải xong. Vui lòng thử lại.',
      );
      return;
    }
    setDownloadError(null);

    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') {
        setDownloadError('Không thể tải ảnh trên thiết bị này.');
        return;
      }
      const link = document.createElement('a');
      link.href = uri;
      link.download = selectedImage.name || 'ket-qua-can-lam-sang';
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }

    try {
      await Share.share({
        title: selectedImage.name,
        message: `${selectedImage.name}\n${uri}`,
        url: uri,
      });
    } catch (error) {
      console.error('[health-record] sharing CLS image failed', {
        fileId: selectedImage.id,
        error,
      });
      setDownloadError('Không thể chia sẻ ảnh. Vui lòng thử lại.');
    }
  };

  const renderKindIcon = (kind: ResultKind) => {
    if (kind === 'BLOOD') return <DropIcon size={42} />;
    if (kind === 'ECG') return <HeartPulseIcon size={38} color="#2F8FEA" />;
    if (kind === 'IMAGING') return <ScanIcon size={38} color="#2F8FEA" />;
    return <FlaskIcon size={38} color="#2F8FEA" />;
  };

  const hasAnyResult = visibleVisits.some((visit) => visit.labResults.length > 0);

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
            Kết quả cận lâm sàng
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
          ) : !hasAnyResult ? (
            <Text style={styles.stateText}>Chưa có kết quả cận lâm sàng.</Text>
          ) : (
            visibleVisits
              .filter((visit) => visit.labResults.length > 0)
              .map((visit) => (
                <View key={visit.id}>
                  {visit.labResults.map((lab) => {
                    const kind = getResultKind(lab.name);
                    const isDone = lab.status === 'COMPLETED';
                    const statusLabel = isDone
                      ? 'Có kết quả'
                      : lab.status === 'IN_PROGRESS'
                        ? 'Đang làm'
                        : 'Đang chờ';
                    const noImages = lab.images.length === 0;
                    return (
                      <View key={lab.id} style={styles.labBlock}>
                        <View style={styles.heroCard}>
                          <View style={styles.heroIcon}>{renderKindIcon(kind)}</View>
                          <View style={styles.heroText}>
                            <Text style={styles.resultName} numberOfLines={2}>{lab.name}</Text>
                            <Text style={styles.resultDate} numberOfLines={2}>
                              {lab.date || visit.date} • {visit.department}
                            </Text>
                            <View style={[styles.statusChip, isDone ? styles.chipDone : styles.chipPending]}>
                              {isDone ? <CheckIcon size={16} color="#15803D" strokeWidth={2.5} /> : null}
                              <Text style={[styles.statusChipText, isDone ? styles.doneText : styles.pendingText]}>
                                {statusLabel}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <Text style={styles.sectionTitle}>Chi tiết kết quả</Text>
                        <View style={styles.detailCard}>
                          <View style={styles.detailRow}>
                            <View style={styles.detailText}>
                              <Text style={styles.detailLabel}>Kết luận</Text>
                              <Text style={styles.detailValue}>
                                {lab.conclusion || 'Chưa có chỉ số chi tiết.'}
                              </Text>
                            </View>
                            <View style={[styles.detailStatus, isDone ? styles.chipDone : styles.chipPending]}>
                              <Text style={[styles.detailStatusText, isDone ? styles.doneText : styles.pendingText]}>
                                {statusLabel}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <TouchableOpacity
                          style={[styles.actionButton, noImages && styles.actionDisabled]}
                          activeOpacity={0.85}
                          disabled={noImages}
                          onPress={() => openImageGallery(lab.images)}
                        >
                          <DownloadIcon size={22} color={COLORS.PRIMARY_LIGHT} />
                          <Text style={styles.actionText}>Tải về kết quả</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.actionButton, noImages && styles.actionDisabled]}
                          activeOpacity={0.85}
                          disabled={noImages}
                          onPress={() => openImageGallery(lab.images)}
                        >
                          <PictureIcon size={22} color={COLORS.PRIMARY_LIGHT} />
                          <Text style={styles.actionText}>Xem hình ảnh chẩn đoán</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ))
          )}
          {!isLoading && !errorMessage && hasAnyResult ? (
            <View style={styles.infoNote}>
              <InfoIcon size={26} color={COLORS.PRIMARY_LIGHT} />
              <Text style={styles.infoText}>Kết quả có thể được cập nhật bởi cơ sở y tế</Text>
            </View>
          ) : null}
        </ScrollView>
      </ScreenContainer>

      <Modal visible={selectedImage !== null} transparent animationType="fade" onRequestClose={closeGallery}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {selectedImage?.name ?? 'Ảnh kết quả'}
            </Text>
            <TouchableOpacity style={styles.closeButton} onPress={closeGallery}>
              <CloseIcon size={18} color={COLORS.TEXT_MUTED} />
            </TouchableOpacity>
          </View>
          <View style={styles.modalImageArea}>
            {selectedImage ? renderImage(selectedImage) : null}
          </View>
          {selectedImages.length > 1 ? (
            <View style={styles.galleryControls}>
              <TouchableOpacity style={styles.galleryButton} onPress={() => moveGallery(-1)}>
                <Text style={styles.galleryButtonText}>Ảnh trước</Text>
              </TouchableOpacity>
              <Text style={styles.galleryCount}>
                {selectedImages.findIndex((image) => image.id === selectedImage?.id) + 1}
                {' / '}
                {selectedImages.length}
              </Text>
              <TouchableOpacity style={styles.galleryButton} onPress={() => moveGallery(1)}>
                <Text style={styles.galleryButtonText}>Ảnh tiếp</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {downloadError ? <Text style={styles.downloadError}>{downloadError}</Text> : null}
          <TouchableOpacity
            style={styles.modalDownloadButton}
            activeOpacity={0.85}
            onPress={() => { void downloadSelectedImage(); }}
          >
            <DownloadIcon size={17} color={COLORS.SURFACE} />
            <Text style={styles.downloadButtonText}>Tải ảnh</Text>
          </TouchableOpacity>
        </View>
      </Modal>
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

  labBlock: { marginBottom: 8 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#E1ECF8',
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  heroIcon: { width: 80, height: 80, alignItems: 'center', justifyContent: 'center', borderRadius: 40, backgroundColor: '#DDEBFA' },
  heroText: { flex: 1, alignItems: 'flex-start' },
  resultName: { fontFamily: FONTS.BOLD, fontSize: 20, lineHeight: 26, color: COLORS.PRIMARY },
  resultDate: { marginTop: 4, fontFamily: FONTS.REGULAR, fontSize: 14, lineHeight: 19, color: COLORS.TEXT_MUTED },
  statusChip: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9999 },
  statusChipText: { fontFamily: FONTS.BOLD, fontSize: 14 },
  chipDone: { backgroundColor: '#DDF7E6' },
  chipPending: { backgroundColor: '#EEF4FA' },
  doneText: { color: '#15803D' },
  pendingText: { color: COLORS.TEXT_MUTED },

  sectionTitle: { marginTop: 20, marginBottom: 10, marginLeft: 2, fontFamily: FONTS.BOLD, fontSize: 19, color: COLORS.PRIMARY_LIGHT },
  detailCard: {
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E1ECF8',
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  detailRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14 },
  detailText: { flex: 1 },
  detailLabel: { fontFamily: FONTS.BOLD, fontSize: 16, color: COLORS.PRIMARY },
  detailValue: { marginTop: 4, fontFamily: FONTS.SEMI_BOLD, fontSize: 15, lineHeight: 21, color: COLORS.TEXT },
  detailStatus: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9999 },
  detailStatusText: { fontFamily: FONTS.BOLD, fontSize: 13 },

  actionButton: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 14,
    borderRadius: 9999,
    backgroundColor: '#E3EEFC',
  },
  actionText: { fontFamily: FONTS.BOLD, fontSize: 16, color: COLORS.PRIMARY },
  actionDisabled: { opacity: 0.45 },

  infoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 22,
    backgroundColor: '#E6F0FC',
  },
  infoText: { flex: 1, fontFamily: FONTS.REGULAR, fontSize: 14, lineHeight: 20, color: COLORS.PRIMARY },

  imageLoading: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#111827' },
  imageUnavailable: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#111827' },
  imageUnavailableText: { paddingHorizontal: 12, textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 13, color: COLORS.SURFACE },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(10, 28, 43, 0.94)' },
  modalHeader: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 },
  modalTitle: { flex: 1, fontFamily: FONTS.SEMI_BOLD, fontSize: 14, color: COLORS.SURFACE },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: COLORS.SURFACE },
  modalImageArea: { width: '100%', height: '62%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 16 },
  largeImage: { width: '100%', height: '100%' },
  galleryControls: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  galleryButton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: '#1F2937' },
  galleryButtonText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11, color: COLORS.SURFACE },
  galleryCount: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: COLORS.SURFACE },
  downloadError: { marginTop: 10, textAlign: 'center', fontFamily: FONTS.REGULAR, fontSize: 12, color: '#FCA5A5' },
  modalDownloadButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: COLORS.PRIMARY,
  },
  downloadButtonText: { fontFamily: FONTS.BOLD, fontSize: 13, color: COLORS.SURFACE },
});