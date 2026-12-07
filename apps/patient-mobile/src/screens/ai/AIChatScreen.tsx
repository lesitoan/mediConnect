import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  TouchableOpacity,
  View,
  type TextProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import ScreenContainer from '../../components/ScreenContainer';
import { ArrowLeftIcon, HistoryIcon } from '../../components/icons';
import { COLORS, FONTS } from '../../constants/theme';
import { sendAiChat, type AiChatSource } from '../../services/aiAssistantService';
import { getApiErrorMessage } from '../../services/apiClient';

type ChatMessage = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  sources?: AiChatSource[];
  isError?: boolean;
};

type QuickChip = {
  id: string;
  label: string;
  prompt: string;
};

type AIChatScreenProps = {
  onPressBack?: () => void;
};

const AI_CHAT_MAX_LENGTH = 2000;
const GREETING_TEXT =
  'Xin chào! Tôi có thể giúp bạn tra cứu bác sĩ, chuyên khoa, lịch khám còn trống và hướng dẫn sử dụng hệ thống.';
const ACTION_PROMPT = 'Tôi muốn tra cứu bác sĩ và chuyên khoa.';
const QUICK_CHIPS: QuickChip[] = [
  { id: 'doctors', label: 'Bác sĩ', prompt: 'Danh sách bác sĩ của phòng khám?' },
  { id: 'specialties', label: 'Chuyên khoa', prompt: 'Có những chuyên khoa nào?' },
  { id: 'slots', label: 'Lịch trống', prompt: 'Tôi muốn tra cứu lịch khám còn trống.' },
  { id: 'guidance', label: 'Hướng dẫn', prompt: 'Đi khám cần chuẩn bị những gì?' },
];

function Text(props: TextProps) {
  return <RNText allowFontScaling={false} {...props} />;
}

function getDateLabel() {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date());
}

function getErrorText(error: unknown) {
  return getApiErrorMessage(error, 'Không thể kết nối với trợ lý AI. Vui lòng thử lại.');
}

function BotAvatar() {
  return (
    <View style={styles.botAvatar}>
      <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
        <Rect x="4" y="7" width="16" height="13" rx="4" fill="#2878B8" />
        <Path d="M12 4v3" stroke="#2878B8" strokeWidth="2" strokeLinecap="round" />
        <Circle cx="9" cy="12" r="1.25" fill="#fff" />
        <Circle cx="15" cy="12" r="1.25" fill="#fff" />
        <Path d="M9 16h6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function VerifiedBadge() {
  return (
    <Svg width={17} height={17} viewBox="0 0 20 20" fill="none">
      <Path
        d="M10 1.8 12.2 3l2.5-.1 1.1 2.2 2.1 1.4-.5 2.5.5 2.4-2.1 1.5-1.1 2.2-2.5-.1L10 16.2l-2.2-1.2-2.5.1-1.1-2.2-2.1-1.5.5-2.4-.5-2.5 2.1-1.4 1.1-2.2 2.5.1L10 1.8Z"
        fill="#2B83C5"
      />
      <Path d="m6.5 9.8 2.2 2.1 4.7-4.7" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function SearchIcon() {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
      <Circle cx="10.8" cy="10.8" r="6.8" stroke="#1F6FB5" strokeWidth="1.8" />
      <Path d="m16 16 4.2 4.2" stroke="#1F6FB5" strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M8.2 10.8h5.2M10.8 8.2v5.2" stroke="#1F6FB5" strokeWidth="1.5" strokeLinecap="round" />
    </Svg>
  );
}

function SendIcon() {
  return (
    <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
      <Path d="m4 5 16 7-16 7 3-7-3-7Z" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
      <Path d="M7 12h13" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function AIChatScreen({ onPressBack }: AIChatScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'greeting', role: 'assistant', text: GREETING_TEXT },
  ]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const requestRef = useRef<AbortController | null>(null);
  const shouldResetSessionRef = useRef(true);
  const nextMessageIdRef = useRef(0);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
    };
  }, []);

  const createMessage = (message: Omit<ChatMessage, 'id'>): ChatMessage => ({
    ...message,
    id: `message-${Date.now()}-${nextMessageIdRef.current++}`,
  });

  const resetConversation = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    shouldResetSessionRef.current = true;
    setInputText('');
    setIsSending(false);
    setMessages([{ id: 'greeting', role: 'assistant', text: GREETING_TEXT }]);
  };

  const sendMessage = async (value: string) => {
    const message = value.trim();
    if (!message || requestRef.current || message.length > AI_CHAT_MAX_LENGTH) {
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    const userMessage = createMessage({ role: 'user', text: message });
    setMessages((currentMessages) => [...currentMessages, userMessage]);
    setInputText('');
    setIsSending(true);

    const timeoutId = setTimeout(
      () => controller.abort(new Error('Trợ lý phản hồi quá lâu. Vui lòng thử lại.')),
      95000,
    );
    try {
      const response = await sendAiChat(
        message,
        shouldResetSessionRef.current,
        controller.signal,
      );
      if (requestRef.current !== controller) {
        return;
      }

      shouldResetSessionRef.current = false;
      const assistantMessage = createMessage({
        role: 'assistant',
        text: response.answer,
        sources: response.sources,
      });
      setMessages((currentMessages) => [...currentMessages, assistantMessage]);
    } catch (error) {
      if (requestRef.current !== controller) {
        return;
      }
      const errorMessage = createMessage({
        role: 'assistant',
        text: controller.signal.aborted
          ? 'Trợ lý phản hồi quá lâu. Vui lòng thử gửi lại câu hỏi.'
          : getErrorText(error),
        isError: true,
      });
      setMessages((currentMessages) => [...currentMessages, errorMessage]);
    } finally {
      clearTimeout(timeoutId);
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsSending(false);
      }
    }
  };

  return (
    <ScreenContainer style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          hitSlop={10}
          onPress={onPressBack}
        >
          <ArrowLeftIcon size={22} color="#263746" />
        </TouchableOpacity>

        <View style={styles.headerAvatar}>
          <BotAvatar />
          <View style={styles.onlineDot} />
        </View>

        <View style={styles.headerTextBlock}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerTitle}>MediCare AI</Text>
            <View style={styles.verifiedBadge}>
              <VerifiedBadge />
            </View>
          </View>
          <View style={styles.headerSubRow}>
            <View style={styles.headerSubDot} />
            <Text style={styles.headerSub}>Trực tuyến 24/7</Text>
          </View>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Bắt đầu cuộc trò chuyện mới"
          hitSlop={10}
          onPress={resetConversation}
        >
          <HistoryIcon size={22} color="#3A4654" strokeWidth={1.8} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.chatContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
        >
          <View style={styles.dateChip}>
            <Text style={styles.dateChipText}>{getDateLabel()}</Text>
          </View>

          {messages.map((message, index) => (
            <View key={message.id}>
              {message.role === 'user' ? (
                <View style={styles.userBubble}>
                  <Text style={styles.userText}>{message.text}</Text>
                </View>
              ) : (
                <View style={styles.botRow}>
                  <BotAvatar />
                  <View style={styles.botColumn}>
                    <View style={[styles.bubble, message.isError && styles.errorBubble]}>
                      <Text style={[styles.bubbleText, message.isError && styles.errorText]}>
                        {message.text}
                      </Text>
                    </View>
                    {message.sources && message.sources.length > 0 ? (
                      <View style={styles.sourcesBox}>
                        <Text style={styles.sourcesTitle}>Nguồn tham khảo</Text>
                        {message.sources.map((source) => (
                          <Text key={source.id} style={styles.sourceText}>
                            {source.title}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                    {index === 0 && messages.length === 1 ? (
                      <TouchableOpacity
                        disabled={isSending}
                        activeOpacity={0.8}
                        onPress={() => void sendMessage(ACTION_PROMPT)}
                      >
                        <LinearGradient
                          colors={['#FFFFFF', '#EAF4FD']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.actionCard}
                        >
                          <LinearGradient
                            colors={['#EBF5FF', '#D3E7FA']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.actionIconBox}
                          >
                            <SearchIcon />
                          </LinearGradient>
                          <View style={styles.actionTextBox}>
                            <Text style={styles.actionTitle}>TRA CỨU BÁC SĨ & CHUYÊN KHOA</Text>
                            <Text style={styles.actionDesc}>
                              Tìm bác sĩ, chuyên khoa hoặc lịch khám còn trống.
                            </Text>
                          </View>
                        </LinearGradient>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              )}
            </View>
          ))}

          {isSending ? (
            <View style={styles.botRow}>
              <BotAvatar />
              <View style={styles.loadingBubble}>
                <ActivityIndicator size="small" color={COLORS.PRIMARY} />
                <Text style={styles.loadingText}>Đang tra cứu...</Text>
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.bottomArea}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
            keyboardShouldPersistTaps="handled"
          >
            {QUICK_CHIPS.map((chip) => (
              <TouchableOpacity
                key={chip.id}
                accessibilityRole="button"
                disabled={isSending}
                style={[styles.chip, isSending && styles.disabledControl]}
                activeOpacity={0.8}
                onPress={() => void sendMessage(chip.prompt)}
              >
                <Text style={styles.chipText}>{chip.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.inputContainer}>
            <TextInput
              style={styles.textInput}
              placeholder="Hỏi về bác sĩ, chuyên khoa, lịch trống..."
              placeholderTextColor="#A9B8C8"
              value={inputText}
              onChangeText={setInputText}
              allowFontScaling={false}
              maxLength={AI_CHAT_MAX_LENGTH}
              editable={!isSending}
              returnKeyType="send"
              onSubmitEditing={() => void sendMessage(inputText)}
            />

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Gửi tin nhắn"
              style={[styles.sendButton, (!inputText.trim() || isSending) && styles.disabledSendButton]}
              disabled={!inputText.trim() || isSending}
              activeOpacity={0.85}
              onPress={() => void sendMessage(inputText)}
            >
              <SendIcon />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { backgroundColor: COLORS.BACKGROUND },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: COLORS.SURFACE,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF2F8',
  },
  headerAvatar: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#19B87A',
    borderWidth: 2,
    borderColor: COLORS.SURFACE,
  },
  headerTextBlock: { flex: 1 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center' },
  headerTitle: { fontFamily: FONTS.BOLD, fontSize: 19, lineHeight: 25, color: '#0F2236' },
  verifiedBadge: { marginLeft: 8 },
  headerSubRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  headerSubDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#19B87A' },
  headerSub: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, lineHeight: 18, color: '#168A60' },
  chatContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 20 },
  dateChip: {
    alignSelf: 'center',
    marginBottom: 16,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#E8EFF9',
  },
  dateChipText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 12, color: '#3F4B5B' },
  botRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18 },
  botAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#D6E8F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botColumn: { flex: 1 },
  bubble: {
    width: '96%',
    padding: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E6EEF8',
    backgroundColor: COLORS.SURFACE,
    shadowColor: COLORS.PRIMARY_LIGHT,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  bubbleText: { fontFamily: FONTS.REGULAR, fontSize: 15, lineHeight: 23, color: COLORS.TEXT },
  errorBubble: { borderColor: '#FECACA', backgroundColor: '#FFF7F7' },
  errorText: { color: '#B42318' },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '96%',
    marginTop: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#C3DDF5',
  },
  actionIconBox: {
    width: 50,
    height: 50,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#C9E0F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextBox: { flex: 1 },
  actionTitle: { fontFamily: FONTS.SEMI_BOLD, fontSize: 14, lineHeight: 20, color: '#164E78' },
  actionDesc: {
    marginTop: 2,
    fontFamily: FONTS.REGULAR,
    fontSize: 12,
    lineHeight: 17,
    color: '#5E6F82',
  },
  sourcesBox: {
    width: '96%',
    marginTop: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#EEF6FC',
  },
  sourcesTitle: { fontFamily: FONTS.SEMI_BOLD, fontSize: 11, color: '#486075' },
  sourceText: { marginTop: 3, fontFamily: FONTS.REGULAR, fontSize: 12, color: '#486075' },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '86%',
    marginBottom: 18,
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 18,
    borderBottomRightRadius: 6,
    backgroundColor: COLORS.PRIMARY,
  },
  userText: { fontFamily: FONTS.REGULAR, fontSize: 15, lineHeight: 22, color: COLORS.SURFACE },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: COLORS.SURFACE,
  },
  loadingText: { fontFamily: FONTS.REGULAR, fontSize: 13, color: '#5E6F82' },
  bottomArea: {
    paddingTop: 11,
    paddingBottom: 10,
    backgroundColor: COLORS.SURFACE,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F8',
  },
  chipRow: { gap: 9, paddingHorizontal: 18, paddingBottom: 11 },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
    paddingHorizontal: 13,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#C5E1FA',
    backgroundColor: COLORS.PRIMARY_TINT,
  },
  chipText: { fontFamily: FONTS.SEMI_BOLD, fontSize: 13, color: COLORS.PRIMARY },
  disabledControl: { opacity: 0.5 },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    marginHorizontal: 18,
    paddingLeft: 15,
    paddingRight: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D3E6F8',
    backgroundColor: COLORS.PRIMARY_TINT,
  },
  textInput: {
    flex: 1,
    height: 44,
    fontFamily: FONTS.REGULAR,
    fontSize: 14,
    color: COLORS.TEXT,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledSendButton: { opacity: 0.45 },
});

export default AIChatScreen;
