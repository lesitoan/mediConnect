import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, View } from 'react-native';
import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import SelectSpecialtyScreen from '../screens/appointments/SelectSpecialtyScreen';
import SelectTimeSlotScreen from '../screens/appointments/SelectTimeSlotScreen';
import ConfirmBookingScreen from '../screens/appointments/ConfirmBookingScreen';
import AppointmentHistoryScreen from '../screens/appointments/AppointmentHistoryScreen';
import RescheduleScreen from '../screens/appointments/RescheduleScreen';
import CancelAppointmentScreen from '../screens/appointments/CancelAppointmentScreen';
import AIChatScreen from '../screens/ai/AIChatScreen';
import HealthRecordScreen from '../screens/records/HealthRecordScreen';
import VisitHistoryScreen from '../screens/records/VisitHistoryScreen';
import LabResultsScreen from '../screens/records/LabResultsScreen';
import PrescriptionScreen from '../screens/records/PrescriptionScreen';
import AllergyHistoryScreen from '../screens/records/AllergyHistoryScreen';
import RatingScreen from '../screens/reviews/RatingScreen';
import ReviewListScreen from '../screens/reviews/ReviewListScreen';
import InvoiceDetailScreen from '../screens/invoices/InvoiceDetailScreen';
import InvoiceListScreen from '../screens/invoices/InvoiceListScreen';
import DoctorSearchScreen from '../screens/search/DoctorSearchScreen';
import DoctorDetailScreen from '../screens/search/DoctorDetailScreen';
import PersonalInfoScreen from '../screens/users/PersonalInfoScreen';
import ChangePasswordScreen from '../screens/users/ChangePasswordScreen';
import AuthNavigator from './AuthNavigator';
import MainTabNavigator from './MainTabNavigator';
import { ROOT_ROUTES } from './routes';
import type { RootStackParamList } from './types';
import {
  ApiClientError,
  getApiErrorMessage,
  setAuthExpiredCallback,
} from '../services/apiClient';
import {
  changePassword,
  getCurrentUser,
  logoutPatient,
} from '../services/authService';
import { cancelAppointment as cancelAppointmentRequest } from '../services/appointmentService';
import { clearTokens } from '../services/tokenStorage';
import { createReview, updateReview } from '../services/reviewsService';

const Stack = createNativeStackNavigator<RootStackParamList>();
type BookingIntent = NonNullable<RootStackParamList[typeof ROOT_ROUTES.SELECT_SPECIALTY]>;

const HEALTH_CATEGORY_ROUTES = {
  VISIT_HISTORY: ROOT_ROUTES.VISIT_HISTORY,
  LAB_RESULTS: ROOT_ROUTES.LAB_RESULTS,
  PRESCRIPTIONS: ROOT_ROUTES.PRESCRIPTION,
  PRESCRIPTION: ROOT_ROUTES.PRESCRIPTION,
} as const;

export default function RootNavigator() {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isSessionRestoring, setIsSessionRestoring] = useState(true);
  const [pendingBooking, setPendingBooking] = useState<BookingIntent | null>(null);
  const navigationRef = useNavigationContainerRef<RootStackParamList>();

  useEffect(() => {
    let isActive = true;
    setAuthExpiredCallback(() => {
      setPendingBooking(null);
      setIsSignedIn(false);
    });

    getCurrentUser()
      .then(async (user) => {
        if (user.role !== 'PATIENT') {
          await clearTokens();
          throw new Error('Tài khoản này không có quyền truy cập cổng bệnh nhân.');
        }
        if (isActive) setIsSignedIn(true);
      })
      .catch(async (error: unknown) => {
        if (error instanceof ApiClientError && error.status === 401) {
          await clearTokens();
        } else if (isActive) {
          const message = getApiErrorMessage(
            error,
            'Không thể khôi phục phiên đăng nhập.',
          );
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.alert(message);
          } else {
            Alert.alert('Không thể khôi phục phiên', message);
          }
        }
      })
      .finally(() => {
        if (isActive) setIsSessionRestoring(false);
      });

    return () => {
      isActive = false;
      setAuthExpiredCallback(undefined);
    };
  }, []);

  useEffect(() => {
    if (!isSignedIn || !pendingBooking || !navigationRef.isReady()) return;
    navigationRef.navigate(ROOT_ROUTES.SELECT_SPECIALTY, pendingBooking);
    setPendingBooking(null);
  }, [isSignedIn, navigationRef, pendingBooking]);

  const handleSignOut = async () => {
    setPendingBooking(null);
    try {
      await logoutPatient();
    } catch (error: unknown) {
      const message = getApiErrorMessage(error, 'Không thể hoàn tất đăng xuất.');
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(`Đã xóa phiên đăng nhập trên thiết bị. ${message}`);
      } else {
        Alert.alert('Đăng xuất', `Đã xóa phiên đăng nhập trên thiết bị. ${message}`);
      }
    } finally {
      setIsSignedIn(false);
    }
  };

  if (isSessionRestoring) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <NavigationContainer key={isSignedIn ? 'authed' : 'guest'} ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isSignedIn ? (
          <>
            <Stack.Screen name={ROOT_ROUTES.MAIN}>
              {() => <MainTabNavigator onSignOut={handleSignOut} />}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.AI_CHAT}>
              {({ navigation }) => (
                <AIChatScreen onPressBack={() => navigation.popToTop()} />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.HEALTH_RECORD}>
              {({ navigation }) => (
                <HealthRecordScreen
                  onPressBack={() => navigation.goBack()}
                  onPressAllergies={() => navigation.navigate(ROOT_ROUTES.ALLERGY_HISTORY)}
                  onPressCategory={(category) => {
                    const normalizedId = category.id.trim().toUpperCase();
                    const route =
                      HEALTH_CATEGORY_ROUTES[normalizedId as keyof typeof HEALTH_CATEGORY_ROUTES];
                    if (route) navigation.navigate(route);
                    else Alert.alert('Thông báo', 'Chức năng đang được phát triển');
                  }}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.ALLERGY_HISTORY}>
              {({ navigation }) => (
                <AllergyHistoryScreen onPressBack={() => navigation.goBack()} />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.VISIT_HISTORY}>
              {({ navigation }) => (
                <VisitHistoryScreen
                  onPressBack={() => navigation.goBack()}
                  onPressLabResults={(consultationId) =>
                    navigation.navigate(ROOT_ROUTES.LAB_RESULTS, { consultationId })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.LAB_RESULTS}>
              {({ navigation, route }) => (
                <LabResultsScreen
                  onPressBack={() => navigation.goBack()}
                  consultationId={route.params?.consultationId}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.PRESCRIPTION}>
              {({ navigation }) => <PrescriptionScreen onPressBack={() => navigation.goBack()} />}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.REVIEW_LIST}>
              {({ navigation }) => (
                <ReviewListScreen
                  onPressBack={() => navigation.goBack()}
                  onSelectVisit={(visit, initialReview, mode) =>
                    navigation.navigate(ROOT_ROUTES.RATING, {
                      visit,
                      initialReview,
                      mode,
                    })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.RATING}>
              {({ navigation, route }) => (
                <RatingScreen
                  visit={route.params.visit}
                  initialReview={route.params.initialReview}
                  mode={route.params.mode}
                  onPressBack={() => navigation.goBack()}
                  onSubmit={async (input) => {
                    if (route.params.mode === 'EDIT') {
                      await updateReview(route.params.visit.consultationId, input);
                      return;
                    }
                    if (route.params.mode === 'CREATE') {
                      await createReview(route.params.visit.consultationId, input);
                      return;
                    }
                    throw new Error('Đánh giá này chỉ được xem, không thể chỉnh sửa.');
                  }}
                  onSubmitSuccess={() => navigation.goBack()}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.SELECT_SPECIALTY}>
              {({ navigation, route }) => (
                <SelectSpecialtyScreen
                  initialSpecialtyId={route.params?.specialtyId}
                  preferredDoctorId={route.params?.doctorId}
                  onPressBack={() => navigation.goBack()}
                  onPressHome={() => navigation.popToTop()}
                  onSelectDoctor={({ profile, specialty, doctor }) =>
                    navigation.navigate(ROOT_ROUTES.SELECT_TIME_SLOT, {
                      profile,
                      specialty,
                      doctor,
                      preferredDateKey: route.params?.dateKey,
                      preferredSlotId: route.params?.slotId,
                    })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.SELECT_TIME_SLOT}>
              {({ navigation, route }) => (
                <SelectTimeSlotScreen
                  doctor={route.params.doctor}
                  preferredDateKey={route.params.preferredDateKey}
                  preferredSlotId={route.params.preferredSlotId}
                  onPressBack={() => navigation.goBack()}
                  onPressHome={() => navigation.popToTop()}
                  onContinue={({ day, slot }) =>
                    navigation.navigate(ROOT_ROUTES.CONFIRM_BOOKING, {
                      profile: route.params.profile,
                      specialty: route.params.specialty,
                      doctor: route.params.doctor,
                      day,
                      slot,
                    })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.CONFIRM_BOOKING}>
              {({ navigation, route }) => (
                <ConfirmBookingScreen
                  profile={route.params.profile}
                  specialty={route.params.specialty}
                  doctor={route.params.doctor}
                  day={route.params.day}
                  slot={route.params.slot}
                  onPressBack={() => navigation.goBack()}
                  onPressHome={() => navigation.popToTop()}
                  onConfirmed={(appointment) => {
                    const message = `Đặt lịch thành công. Mã phiếu hẹn: ${appointment.code}`;
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.alert(message);
                      navigation.popToTop();
                      return;
                    }
                    Alert.alert('Đặt lịch thành công', `Mã phiếu hẹn: ${appointment.code}`, [
                      { text: 'Về trang chủ', onPress: () => navigation.popToTop() },
                    ]);
                  }}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.APPOINTMENT_HISTORY}>
              {({ navigation }) => (
                <AppointmentHistoryScreen
                  onPressBack={() => navigation.goBack()}
                  onPressNewBooking={() => navigation.navigate(ROOT_ROUTES.SELECT_SPECIALTY)}
                  onPressReschedule={(appointmentId, _appointmentCode) =>
                    navigation.navigate(ROOT_ROUTES.RESCHEDULE, { appointmentId })
                  }
                  onPressCancel={(appointmentId, appointmentCode) =>
                    navigation.navigate(ROOT_ROUTES.CANCEL_APPOINTMENT, {
                      appointmentId,
                      appointmentCode,
                    })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.RESCHEDULE}>
              {({ navigation, route }) => (
                <RescheduleScreen
                  appointmentId={route.params.appointmentId}
                  onPressBack={() => navigation.goBack()}
                  onConfirmed={() => navigation.goBack()}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.CANCEL_APPOINTMENT}>
              {({ navigation, route }) => (
                <CancelAppointmentScreen
                  appointmentId={route.params.appointmentId}
                  appointmentCode={route.params.appointmentCode}
                  onPressBack={() => navigation.goBack()}
                  onPressReschedule={() => {
                    navigation.replace(ROOT_ROUTES.RESCHEDULE, {
                      appointmentId: route.params.appointmentId,
                    });
                  }}
                  onConfirmCancel={() => {
                    void cancelAppointmentRequest(route.params.appointmentId)
                      .then(() => {
                        if (Platform.OS === 'web' && typeof window !== 'undefined') {
                          window.alert('Đã hủy lịch hẹn.');
                        } else {
                          Alert.alert('Thành công', 'Đã hủy lịch hẹn.');
                        }
                        navigation.goBack();
                      })
                      .catch((error: unknown) => {
                        const message = getApiErrorMessage(
                          error,
                          'Không thể hủy lịch hẹn. Vui lòng thử lại.',
                        );
                        if (Platform.OS === 'web' && typeof window !== 'undefined') {
                          window.alert(message);
                        } else {
                          Alert.alert('Không thể hủy lịch', message);
                        }
                      });
                  }}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.INVOICE_LIST}>
              {({ navigation }) => (
                <InvoiceListScreen
                  onPressBack={() => navigation.goBack()}
                  onPressInvoice={(invoice) =>
                    navigation.navigate(ROOT_ROUTES.INVOICE_DETAIL, { invoiceId: invoice.id })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.INVOICE_DETAIL}>
              {({ navigation, route }) => (
                <InvoiceDetailScreen
                  invoiceId={route.params.invoiceId}
                  onPressBack={() => navigation.goBack()}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.SEARCH}>
              {({ navigation }) => (
                <DoctorSearchScreen
                  onPressBack={() =>
                    navigation.canGoBack() ? navigation.goBack() : navigation.navigate(ROOT_ROUTES.MAIN)
                  }
                  onPressBook={(doctor) =>
                    navigation.navigate(ROOT_ROUTES.SELECT_SPECIALTY, {
                      doctorId: doctor.id,
                      specialtyId: doctor.specialtyId,
                    })
                  }
                  onPressAskAI={() => navigation.navigate(ROOT_ROUTES.AI_CHAT)}
                  onPressViewDetail={(doctor) =>
                    navigation.navigate(ROOT_ROUTES.DOCTOR_DETAIL, { doctorId: doctor.id })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.DOCTOR_DETAIL}>
              {({ navigation, route }) => (
                <DoctorDetailScreen
                  doctorId={route.params.doctorId}
                  onPressBack={() => navigation.goBack()}
                  onPressBook={() => navigation.navigate(ROOT_ROUTES.SELECT_SPECIALTY)}
                  onPressChat={() => navigation.navigate(ROOT_ROUTES.AI_CHAT)}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.PERSONAL_INFO}>
              {({ navigation }) => (
                <PersonalInfoScreen onPressBack={() => navigation.goBack()} />
              )}
            </Stack.Screen>

            <Stack.Screen name={ROOT_ROUTES.CHANGE_PASSWORD}>
              {({ navigation }) => (
                <ChangePasswordScreen
                  onPressBack={() => navigation.goBack()}
                  onSubmit={async ({ currentPassword, newPassword }) => {
                    await changePassword(currentPassword, newPassword);
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.alert('Mật khẩu đã được cập nhật. Vui lòng đăng nhập lại.');
                      setPendingBooking(null);
                      setIsSignedIn(false);
                      return;
                    }
                    Alert.alert(
                      'Đổi mật khẩu thành công',
                      'Vui lòng đăng nhập lại bằng mật khẩu mới.',
                      [
                        {
                          text: 'Đăng nhập',
                          onPress: () => {
                            setPendingBooking(null);
                            setIsSignedIn(false);
                          },
                        },
                      ],
                    );
                  }}
                />
              )}
            </Stack.Screen>
          </>
        ) : (
          <>
            <Stack.Screen name={ROOT_ROUTES.AUTH}>
              {() => <AuthNavigator onSignIn={() => setIsSignedIn(true)} />}
            </Stack.Screen>
            <Stack.Screen name={ROOT_ROUTES.SEARCH}>
              {({ navigation }) => (
                <DoctorSearchScreen
                  onPressBack={() => navigation.navigate(ROOT_ROUTES.AUTH)}
                  onPressBook={(doctor) => {
                    setPendingBooking({
                      doctorId: doctor.id,
                      specialtyId: doctor.specialtyId,
                    });
                    navigation.navigate(ROOT_ROUTES.AUTH);
                  }}
                  onPressAskAI={() => navigation.navigate(ROOT_ROUTES.AUTH)}
                  onPressViewDetail={(doctor) =>
                    navigation.navigate(ROOT_ROUTES.DOCTOR_DETAIL, { doctorId: doctor.id })
                  }
                />
              )}
            </Stack.Screen>
            <Stack.Screen name={ROOT_ROUTES.DOCTOR_DETAIL}>
              {({ navigation, route }) => (
                <DoctorDetailScreen
                  doctorId={route.params.doctorId}
                  onPressBack={() => navigation.goBack()}
                  onPressBook={() => navigation.navigate(ROOT_ROUTES.AUTH)}
                  onPressChat={() => navigation.navigate(ROOT_ROUTES.AUTH)}
                />
              )}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}