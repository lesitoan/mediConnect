import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  AcademicTitle,
  AppointmentBookingSource,
  CareSessionStatus,
  PatientGender,
  PrismaClient,
  Prisma,
  type Doctor,
  type Patient,
  type Specialty,
  type User,
  UserStatus,
} from '../src/generated/prisma/client';
import { PermissionEnum } from '../src/modules/authentication/constants/permissions.constant';
import { getCurrentTime } from '../src/common/utils/e2e-clock';
import { normalizePhone } from '../src/common/utils/normalize-phone';
import { RoleEnum } from '../src/modules/users/constants/roles.constant';
import {
  DIAGNOSTIC_ROOMS,
  findDiagnosticService,
} from '../src/modules/examinations/diagnostic-catalog';
import { DiagnosticResultFilesService } from '../src/modules/diagnostic-results/diagnostic-result-files.service';
import { seedRbac } from './seed-rbac';

const DEFAULT_PASSWORD = '123456';
const EMAIL_DOMAIN = 'mediconnect.com';
const SEED_NOW = getCurrentTime();
const HISTORY_DAYS = 14;
const FUTURE_DAYS = 14;

function toEmail(fullName: string): string {
  const local = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  return `${local}@${EMAIL_DOMAIN}`;
}

function formatVietnamDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function clinicDateStr(offsetDays = 0): string {
  const d = new Date(SEED_NOW.getTime() + offsetDays * 86400000);
  return formatVietnamDate(d);
}

function clinicDateOnly(offsetDays = 0): Date {
  return new Date(`${clinicDateStr(offsetDays)}T00:00:00.000Z`);
}

function clinicDateTime(offsetDays: number, hour: number, minute = 0): Date {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${clinicDateStr(offsetDays)}T${hh}:${mm}:00+07:00`);
}

function clampToNow(date: Date): Date {
  return date.getTime() > SEED_NOW.getTime() ? new Date(SEED_NOW) : date;
}

function shiftMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60000);
}

// ============================================================================
// Reusable accounts, specialties, and patients (matching seed-clean.ts)
// ============================================================================

const ADMINS = [
  { fullName: 'Nguyễn Hoàng Minh', phone: '0905100001' },
  { fullName: 'Trần Lan Anh', phone: '0905100002' },
];

const RECEPTIONISTS = [
  { fullName: 'Phạm Thị Thảo', phone: '0905200001' },
  { fullName: 'Lê Minh Trang', phone: '0905200002' },
];

const SPECIALTIES = [
  {
    code: 'SPEC-GEN',
    name: 'Nội tổng quát',
    roomCode: 'P101',
    consultationFee: 200000,
    description:
      'Khám, chẩn đoán và điều trị ngoại trú các bệnh lý nội khoa người lớn, theo dõi tăng huyết áp, đái tháo đường và rối loạn chuyển hóa.',
    doctors: [
      {
        doctorCode: 'BS-001',
        licenseNumber: 'CCHN-DN-2020-001',
        academicTitle: AcademicTitle.ASSOCIATE_PROFESSOR,
        qualification: 'TS.BS',
        fullName: 'Nguyễn Minh An',
        phone: '0905300001',
        bio: 'Chuyên khám nội tổng quát người trưởng thành, quản lý tăng huyết áp và tư vấn dự phòng tim mạch.',
      },
      {
        doctorCode: 'BS-002',
        licenseNumber: 'CCHN-DN-2020-002',
        academicTitle: null,
        qualification: 'ThS.BS',
        fullName: 'Trần Thu Hà',
        phone: '0905300002',
        bio: 'Chuyên điều trị đái tháo đường, rối loạn mỡ máu và theo dõi bệnh nội khoa mạn tính.',
      },
    ],
  },
  {
    code: 'SPEC-SUR',
    name: 'Ngoại tổng quát',
    roomCode: 'P102',
    consultationFee: 220000,
    description:
      'Khám, đánh giá ban đầu các bệnh lý ngoại khoa, chăm sóc vết thương, thay băng, cắt chỉ và theo dõi sau phẫu thuật.',
    doctors: [
      {
        doctorCode: 'BS-003',
        licenseNumber: 'CCHN-DN-2020-003',
        academicTitle: null,
        qualification: 'BS.CKII',
        fullName: 'Lê Quốc Bình',
        phone: '0905300003',
        bio: 'Chuyên khám ngoại tổng quát, bệnh lý tiêu hóa - hậu môn trực tràng và tư vấn can thiệp ngoại khoa.',
      },
      {
        doctorCode: 'BS-004',
        licenseNumber: 'CCHN-DN-2020-004',
        academicTitle: null,
        qualification: 'BS.CKI',
        fullName: 'Phạm Hoàng Nam',
        phone: '0905300004',
        bio: 'Chuyên chăm sóc vết thương ngoại khoa, cắt chỉ và theo dõi phục hồi sau phẫu thuật.',
      },
    ],
  },
  {
    code: 'SPEC-PED',
    name: 'Nhi khoa',
    roomCode: 'P103',
    consultationFee: 220000,
    description:
      'Khám và điều trị ngoại trú các bệnh lý hô hấp, tiêu hóa ở trẻ em; theo dõi tăng trưởng và tư vấn dinh dưỡng.',
    doctors: [
      {
        doctorCode: 'BS-005',
        licenseNumber: 'CCHN-DN-2020-005',
        academicTitle: null,
        qualification: 'TS.BS',
        fullName: 'Võ Ngọc Mai',
        phone: '0905300005',
        bio: 'Chuyên khám hô hấp nhi, hen phế quản trẻ em và tư vấn chăm sóc sức khỏe trẻ nhỏ.',
      },
      {
        doctorCode: 'BS-006',
        licenseNumber: 'CCHN-DN-2020-006',
        academicTitle: null,
        qualification: 'ThS.BS',
        fullName: 'Đặng Gia Huy',
        phone: '0905300006',
        bio: 'Chuyên khám tiêu hóa nhi, theo dõi phát triển thể chất và tư vấn dinh dưỡng theo độ tuổi.',
      },
    ],
  },
  {
    code: 'SPEC-OBG',
    name: 'Sản phụ khoa',
    roomCode: 'P104',
    consultationFee: 250000,
    description:
      'Khám phụ khoa, tư vấn sức khỏe sinh sản và khám thai định kỳ trong phạm vi chăm sóc ngoại trú.',
    doctors: [
      {
        doctorCode: 'BS-007',
        licenseNumber: 'CCHN-DN-2020-007',
        academicTitle: null,
        qualification: 'BS.CKII',
        fullName: 'Bùi Thảo Linh',
        phone: '0905300007',
        bio: 'Chuyên khám phụ khoa, tầm soát bệnh lý phụ khoa và tư vấn sức khỏe sinh sản.',
      },
      {
        doctorCode: 'BS-008',
        licenseNumber: 'CCHN-DN-2020-008',
        academicTitle: null,
        qualification: 'ThS.BS',
        fullName: 'Hoàng Khánh Vy',
        phone: '0905300008',
        bio: 'Chuyên khám thai định kỳ, theo dõi thai kỳ và tư vấn chăm sóc mẹ và bé.',
      },
    ],
  },
  {
    code: 'SPEC-ENT',
    name: 'Tai Mũi Họng',
    roomCode: 'P105',
    consultationFee: 200000,
    description:
      'Khám, nội soi và điều trị ngoại trú các bệnh lý tai, mũi, họng và viêm xoang ở người lớn và trẻ em.',
    doctors: [
      {
        doctorCode: 'BS-009',
        licenseNumber: 'CCHN-DN-2020-009',
        academicTitle: AcademicTitle.ASSOCIATE_PROFESSOR,
        qualification: 'TS.BS',
        fullName: 'Đỗ Đức Khang',
        phone: '0905300009',
        bio: 'Chuyên khám viêm mũi xoang mạn tính, nội soi tai mũi họng và điều trị rối loạn thanh quản.',
      },
      {
        doctorCode: 'BS-010',
        licenseNumber: 'CCHN-DN-2020-010',
        academicTitle: null,
        qualification: 'BS.CKI',
        fullName: 'Ngô Thanh Trúc',
        phone: '0905300010',
        bio: 'Chuyên khám viêm tai giữa, viêm VA/amidan và bệnh lý tai mũi họng ở trẻ em.',
      },
    ],
  },
  {
    code: 'SPEC-DER',
    name: 'Da liễu',
    roomCode: 'P106',
    consultationFee: 250000,
    description:
      'Khám và điều trị các bệnh lý về da, tóc, móng như mụn trứng cá, viêm da cơ địa, chàm và mề đay.',
    doctors: [
      {
        doctorCode: 'BS-011',
        licenseNumber: 'CCHN-DN-2020-011',
        academicTitle: null,
        qualification: 'ThS.BS',
        fullName: 'Dương Hải Yến',
        phone: '0905300011',
        bio: 'Chuyên điều trị mụn trứng cá, chăm sóc phục hồi da và các bệnh da liễu thường gặp.',
      },
      {
        doctorCode: 'BS-012',
        licenseNumber: 'CCHN-DN-2020-012',
        academicTitle: null,
        qualification: 'BS.CKII',
        fullName: 'Mai Tuấn Kiệt',
        phone: '0905300012',
        bio: 'Chuyên điều trị viêm da dị ứng, chàm, mề đay mạn tính và bệnh lý da tự miễn.',
      },
    ],
  },
  {
    code: 'SPEC-RHE',
    name: 'Nội cơ xương khớp',
    roomCode: 'P107',
    consultationFee: 250000,
    description:
      'Khám và điều trị nội khoa các bệnh thoái hóa khớp, đau cột sống, loãng xương, gút và viêm gân.',
    doctors: [
      {
        doctorCode: 'BS-013',
        licenseNumber: 'CCHN-DN-2020-013',
        academicTitle: AcademicTitle.ASSOCIATE_PROFESSOR,
        qualification: 'TS.BS',
        fullName: 'Tạ Minh Quân',
        phone: '0905300013',
        bio: 'Chuyên điều trị thoái hóa khớp gối, thoái hóa cột sống và quản lý loãng xương.',
      },
      {
        doctorCode: 'BS-014',
        licenseNumber: 'CCHN-DN-2020-014',
        academicTitle: null,
        qualification: 'BS.CKI',
        fullName: 'Lý Phương Anh',
        phone: '0905300014',
        bio: 'Chuyên điều trị bệnh gút, viêm khớp dạng thấp và chấn thương phần mềm gân cơ.',
      },
    ],
  },
  {
    code: 'SPEC-OPH',
    name: 'Mắt',
    roomCode: 'P108',
    consultationFee: 200000,
    description:
      'Khám mắt tổng quát, đo khúc xạ, đánh giá thị lực, điều trị khô mắt và tầm soát tăng nhãn áp.',
    doctors: [
      {
        doctorCode: 'BS-015',
        licenseNumber: 'CCHN-DN-2020-015',
        academicTitle: null,
        qualification: 'BS.CKII',
        fullName: 'Cao Nhật Minh',
        phone: '0905300015',
        bio: 'Chuyên khám mắt tổng quát, đo khúc xạ và tư vấn điều chỉnh tật khúc xạ.',
      },
      {
        doctorCode: 'BS-016',
        licenseNumber: 'CCHN-DN-2020-016',
        academicTitle: null,
        qualification: 'ThS.BS',
        fullName: 'Đinh Bảo Ngọc',
        phone: '0905300016',
        bio: 'Chuyên điều trị hội chứng khô mắt, viêm kết mạc và theo dõi nhãn áp định kỳ.',
      },
    ],
  },
] as const;

const DIAGNOSTIC_DOCTORS = [
  {
    specialtyCode: 'CLS-LAB',
    doctorCode: 'BS-017',
    fullName: 'Phan Minh Khoa',
    phone: '0905300017',
  },
  {
    specialtyCode: 'CLS-US',
    doctorCode: 'BS-018',
    fullName: 'Nguyễn Hoài Phương',
    phone: '0905300018',
  },
  {
    specialtyCode: 'CLS-XRAY',
    doctorCode: 'BS-019',
    fullName: 'Trần Quang Huy',
    phone: '0905300019',
  },
] as const;

const PATIENTS = [
  {
    patientCode: 'BN-0001',
    fullName: 'Nguyễn Bảo Châu',
    phone: '0905400001',
    gender: PatientGender.FEMALE,
    dateOfBirth: new Date('1996-05-14T00:00:00.000Z'),
    nationalId: '048196001001',
    address: '124 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng',
    emergencyContactName: 'Nguyễn Văn Hùng',
    emergencyContactPhone: '0905400101',
  },
  {
    patientCode: 'BN-0002',
    fullName: 'Trần Văn Thành',
    phone: '0905400002',
    gender: PatientGender.MALE,
    dateOfBirth: new Date('1988-09-22T00:00:00.000Z'),
    nationalId: '048088001002',
    address: '45 Lê Duẩn, Quận Hải Châu, TP. Đà Nẵng',
    emergencyContactName: 'Trần Thị Mai',
    emergencyContactPhone: '0905400102',
  },
  {
    patientCode: 'BN-0003',
    fullName: 'Lê Thị Mỹ Duyên',
    phone: '0905400003',
    gender: PatientGender.FEMALE,
    dateOfBirth: new Date('1992-03-08T00:00:00.000Z'),
    nationalId: '048192001003',
    address: '78 Điện Biên Phủ, Quận Thanh Khê, TP. Đà Nẵng',
    emergencyContactName: 'Lê Minh Tuấn',
    emergencyContactPhone: '0905400103',
  },
  {
    patientCode: 'BN-0004',
    fullName: 'Phạm Quốc Bảo',
    phone: '0905400004',
    gender: PatientGender.MALE,
    dateOfBirth: new Date('1979-11-30T00:00:00.000Z'),
    nationalId: '048079001004',
    address: '210 Ngô Quyền, Quận Sơn Trà, TP. Đà Nẵng',
    emergencyContactName: 'Phạm Thị Lan',
    emergencyContactPhone: '0905400104',
  },
  {
    patientCode: 'BN-0005',
    fullName: 'Hoàng Thị Hồng',
    phone: '0905400005',
    gender: PatientGender.FEMALE,
    dateOfBirth: new Date('1985-07-19T00:00:00.000Z'),
    nationalId: '048185001005',
    address: '56 Phan Châu Trinh, Quận Hải Châu, TP. Đà Nẵng',
    emergencyContactName: 'Hoàng Văn Long',
    emergencyContactPhone: '0905400105',
  },
  {
    patientCode: 'BN-0006',
    fullName: 'Vũ Minh Đức',
    phone: '0905400006',
    gender: PatientGender.MALE,
    dateOfBirth: new Date('1999-01-25T00:00:00.000Z'),
    nationalId: '048099001006',
    address: '19 Tôn Đức Thắng, Quận Liên Chiểu, TP. Đà Nẵng',
    emergencyContactName: 'Vũ Thị Hạnh',
    emergencyContactPhone: '0905400106',
  },
  {
    patientCode: 'BN-0007',
    fullName: 'Đặng Thị Kim Ngân',
    phone: '0905400007',
    gender: PatientGender.FEMALE,
    dateOfBirth: new Date('1994-12-03T00:00:00.000Z'),
    nationalId: '048194001007',
    address: '88 Ngũ Hành Sơn, Quận Ngũ Hành Sơn, TP. Đà Nẵng',
    emergencyContactName: 'Đặng Văn Hải',
    emergencyContactPhone: '0905400107',
  },
  {
    patientCode: 'BN-0008',
    fullName: 'Bùi Thanh Sơn',
    phone: '0905400008',
    gender: PatientGender.MALE,
    dateOfBirth: new Date('1974-06-11T00:00:00.000Z'),
    nationalId: '048074001008',
    address: '302 Cách Mạng Tháng 8, Quận Cẩm Lệ, TP. Đà Nẵng',
    emergencyContactName: 'Bùi Thị Tuyết',
    emergencyContactPhone: '0905400108',
  },
  {
    patientCode: 'BN-0010',
    fullName: 'Võ Thanh Tùng',
    phone: '0905400012',
    gender: PatientGender.MALE,
    dateOfBirth: new Date('1991-08-17T00:00:00.000Z'),
    nationalId: '048091001010',
    address: '64 Trần Phú, Quận Hải Châu, TP. Đà Nẵng',
    emergencyContactName: 'Võ Thị Nga',
    emergencyContactPhone: '0905400110',
  },
  {
    patientCode: 'BN-0011',
    fullName: 'Trương Ngọc Hân',
    phone: '0905400013',
    gender: PatientGender.FEMALE,
    dateOfBirth: new Date('1995-04-21T00:00:00.000Z'),
    nationalId: '048195001011',
    address: '152 Hoàng Diệu, Quận Hải Châu, TP. Đà Nẵng',
    emergencyContactName: 'Trương Minh Vũ',
    emergencyContactPhone: '0905400111',
  },
] as const;

// ============================================================================
// Demo Operational Cases (14 days history + today's workflow + upcoming)
// ============================================================================

type DemoBilling =
  'UNPAID' | 'PAID_CASH' | 'PAID_SEPAY' | 'REFUNDED' | 'REFUND_REQUESTED';

type DemoLabs =
  'WAITING' | 'COMPLETE' | 'HBA1C' | 'US_PREGNANCY' | 'JOINT_PANEL';

interface PrescriptionItem {
  name: string;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
  days: number;
  quantity: number;
  instructions: string;
}

interface DemoCase {
  number: number;
  demoTag: string;
  reason: string;
  doctor: string;
  patient: number; // index into PATIENTS (8 = walk-in BN-0009)
  offset: number;
  hour: number;
  minute?: number;
  status: CareSessionStatus;
  source?: AppointmentBookingSource;
  billing?: DemoBilling;
  labs?: DemoLabs;
  attachLabFile?: boolean;
  pendingResolution?: boolean;
  cancellationReason?: string;
  diagnosis?: {
    code: string;
    name: string;
    secondary?: { code: string; name: string };
  };
  clinicalNotes?: string;
  patientAdvice?: string;
  prescription?: PrescriptionItem[];
  review?: {
    doctorRating: number;
    serviceRating: number;
    comment: string;
  };
}

const DEMO_CASES: DemoCase[] = [
  // --------------------------------------------------------------------------
  // A. HISTORICAL OPERATIONAL DATA (-14 to -1 days): strictly finalized states
  // --------------------------------------------------------------------------
  {
    number: 1,
    demoTag: 'Lịch sử khám',
    reason: 'Khám định kỳ theo dõi tăng huyết áp',
    doctor: 'BS-001',
    patient: 3,
    offset: -14,
    hour: 9,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    diagnosis: { code: 'I10', name: 'Tăng huyết áp vô căn (nguyên phát)' },
    clinicalNotes:
      'Huyết áp 135/85 mmHg, mạch 74 lần/phút. Bệnh nhân tuân thủ thuốc tốt, không đau ngực hay khó thở.',
    patientAdvice:
      'Duy trì chế độ ăn giảm muối, đi bộ 30 phút mỗi ngày, đo huyết áp tại nhà buổi sáng và tái khám sau 2 tuần.',
    prescription: [
      {
        name: 'Amlodipine',
        strength: '5 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '1 lần/ngày (buổi sáng)',
        days: 14,
        quantity: 14,
        instructions: 'Uống sau ăn sáng vào khung giờ cố định.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment:
        'Bác sĩ tư vấn kỹ chế độ ăn uống và theo dõi huyết áp tại nhà, thời gian chờ nhanh.',
    },
  },
  {
    number: 2,
    demoTag: 'Lịch sử khám',
    reason: 'Nghẹt mũi, đau vùng trán và chảy dịch mũi kéo dài 5 ngày',
    doctor: 'BS-009',
    patient: 0,
    offset: -13,
    hour: 10,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'J01.9', name: 'Viêm xoang cấp không đặc hiệu' },
    clinicalNotes:
      'Nội soi mũi họng: niêm mạc mũi phù nề, khe giữa có dịch nhầy đục. Không sốt cao.',
    patientAdvice:
      'Rửa mũi bằng nước muối sinh lý 2 lần/ngày, giữ ấm vùng cổ mũi, tránh môi trường điều hòa quá lạnh.',
    prescription: [
      {
        name: 'Cefuroxime',
        strength: '500 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '2 lần/ngày (sáng, tối)',
        days: 7,
        quantity: 14,
        instructions: 'Uống sau bữa ăn, không tự ý ngưng thuốc sớm.',
      },
      {
        name: 'Natri clorid 0.9%',
        strength: '70 ml',
        dose: 'Xịt rửa 2 bên mũi',
        route: 'Xịt mũi',
        frequency: '2–3 lần/ngày',
        days: 7,
        quantity: 1,
        instructions: 'Xịt rửa nhẹ nhàng trước khi ngủ.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Bác sĩ nội soi nhẹ nhàng, giải thích rõ tình trạng xoang.',
    },
  },
  {
    number: 3,
    demoTag: 'Lịch sử khám + CLS',
    reason: 'Đau âm ỉ khớp gối phải khi lên xuống cầu thang',
    doctor: 'BS-013',
    patient: 7,
    offset: -12,
    hour: 9,
    minute: 30,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    labs: 'JOINT_PANEL',
    diagnosis: { code: 'M17.9', name: 'Thoái hóa khớp gối không đặc hiệu' },
    clinicalNotes:
      'Khớp gối phải không sưng nóng, dấu bào gỗ dương tính nhẹ, tầm vận động còn tốt. X-quang khớp gối có dấu hiệu thoái hóa nhẹ, acid uric trong giới hạn bình thường.',
    patientAdvice:
      'Hạn chế ngồi xổm, leo cầu thang nhiều; tập bài tập tăng sức mạnh cơ tứ đầu đùi.',
    prescription: [
      {
        name: 'Celecoxib',
        strength: '200 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '1 lần/ngày',
        days: 7,
        quantity: 7,
        instructions: 'Uống sau ăn no.',
      },
      {
        name: 'Glucosamine sulfate',
        strength: '1500 mg',
        dose: '1 gói',
        route: 'Uống',
        frequency: '1 lần/ngày',
        days: 14,
        quantity: 14,
        instructions: 'Pha với nước ấm, uống trong hoặc sau bữa ăn.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 4,
      comment: 'Phòng khám sạch sẽ, kết quả xét nghiệm và X-quang trả nhanh.',
    },
  },
  {
    number: 4,
    demoTag: 'Lịch sử khám',
    reason: 'Nổi mẩn đỏ, ngứa nhiều vùng cánh tay sau khi ăn đồ lạ',
    doctor: 'BS-011',
    patient: 2,
    offset: -11,
    hour: 14,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'L50.0', name: 'Mề đay dị ứng' },
    clinicalNotes:
      'Sẩn phù rải rác mặt trước hai cẳng tay, ngứa nhiều, không phù mạch, không khó thở.',
    patientAdvice:
      'Tránh thực phẩm nghi ngờ gây dị ứng, không gãi làm trầy xước da, tái khám ngay nếu xuất hiện khó thở.',
    prescription: [
      {
        name: 'Cetirizine',
        strength: '10 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '1 lần/ngày (buổi tối)',
        days: 5,
        quantity: 5,
        instructions: 'Uống sau ăn tối, thuốc có thể gây buồn ngủ nhẹ.',
      },
    ],
    review: {
      doctorRating: 4,
      serviceRating: 5,
      comment: 'Lễ tân hướng dẫn tận tình, uống thuốc 2 ngày đã giảm ngứa rõ.',
    },
  },
  {
    number: 5,
    demoTag: 'Lịch sử hủy lịch',
    reason: 'Khám tư vấn dinh dưỡng định kỳ cho bé',
    doctor: 'BS-006',
    patient: 4,
    offset: -11,
    hour: 10,
    status: 'CANCELLED',
    cancellationReason: 'Gia đình có việc đột xuất, xin phép đặt lại tuần sau.',
  },
  {
    number: 6,
    demoTag: 'Lịch sử khám + HbA1c',
    reason: 'Kiểm tra đường huyết định kỳ và xét nghiệm HbA1c',
    doctor: 'BS-002',
    patient: 1,
    offset: -10,
    hour: 8,
    minute: 30,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    labs: 'HBA1C',
    diagnosis: {
      code: 'E11.9',
      name: 'Đái tháo đường type 2 chưa có biến chứng',
    },
    clinicalNotes:
      'Đường huyết đói 6.8 mmol/L, HbA1c 6.7%. Kiểm soát đường huyết đạt mục tiêu điều trị.',
    patientAdvice:
      'Tiếp tục chế độ ăn ít tinh bột nhanh, duy trì vận động 150 phút/tuần, kiểm tra lại HbA1c sau 3 tháng.',
    prescription: [
      {
        name: 'Metformin',
        strength: '500 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '2 lần/ngày (sáng, tối)',
        days: 14,
        quantity: 28,
        instructions: 'Uống ngay sau bữa ăn để giảm kích ứng dạ dày.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment:
        'Bác sĩ Hà theo dõi bệnh án rất chi tiết, dễ tra cứu trên hệ thống.',
    },
  },
  {
    number: 7,
    demoTag: 'Lịch sử khám',
    reason: 'Ho có đờm nhẹ về đêm, không sốt',
    doctor: 'BS-005',
    patient: 6,
    offset: -10,
    hour: 15,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'J20.9', name: 'Viêm phế quản cấp không đặc hiệu' },
    clinicalNotes:
      'Phổi thông khí đều hai bên, ít ran ngáy nhẹ, SpO2 99%, không co kéo cơ hô hấp.',
    patientAdvice: 'Uống đủ nước ấm, tránh khói bụi và đồ uống lạnh.',
    prescription: [
      {
        name: 'Acetylcysteine',
        strength: '200 mg',
        dose: '1 gói',
        route: 'Uống',
        frequency: '2 lần/ngày',
        days: 5,
        quantity: 10,
        instructions: 'Hòa tan với nước ấm, uống sau ăn.',
      },
    ],
  },
  {
    number: 8,
    demoTag: 'Lịch sử khám + Siêu âm',
    reason: 'Khám thai định kỳ tuần 22 và siêu âm kiểm tra',
    doctor: 'BS-008',
    patient: 4,
    offset: -9,
    hour: 9,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    labs: 'US_PREGNANCY',
    diagnosis: { code: 'Z34.0', name: 'Theo dõi thai kỳ bình thường' },
    clinicalNotes:
      'Thai phát triển tương ứng tuổi thai, tim thai đều 148 lần/phút, huyết áp mẹ 115/70 mmHg.',
    patientAdvice:
      'Bổ sung sắt và canxi đầy đủ, theo dõi cử động thai mỗi ngày, hẹn tái khám sau 4 tuần.',
    prescription: [
      {
        name: 'Sắt fumarat + Acid folic',
        strength: '200 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '1 lần/ngày',
        days: 30,
        quantity: 30,
        instructions: 'Uống sau ăn sáng 1 giờ, tránh uống cùng sữa hoặc trà.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Bác sĩ siêu âm và giải thích các chỉ số thai kỳ rất chu đáo.',
    },
  },
  {
    number: 9,
    demoTag: 'Lịch sử không đến',
    reason: 'Kiểm tra vết thương phần mềm cẳng chân',
    doctor: 'BS-004',
    patient: 5,
    offset: -9,
    hour: 8,
    status: 'NO_SHOW',
  },
  {
    number: 10,
    demoTag: 'Lịch sử khám',
    reason: 'Mỏi mắt, nhìn xa hơi mờ khi làm việc máy tính nhiều',
    doctor: 'BS-015',
    patient: 5,
    offset: -8,
    hour: 10,
    minute: 30,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: {
      code: 'H52.1',
      name: 'Cận thị nhẹ',
      secondary: { code: 'H04.1', name: 'Hội chứng khô mắt' },
    },
    clinicalNotes:
      'Thị lực không kính MP 7/10, MT 8/10. Kết mạc hơi khô, nhãn áp trong giới hạn bình thường.',
    patientAdvice:
      'Áp dụng quy tắc 20-20-20 khi dùng màn hình, nhỏ nước mắt nhân tạo đều đặn.',
    prescription: [
      {
        name: 'Natri hyaluronat 0.1%',
        strength: '5 ml',
        dose: '1–2 giọt/mắt',
        route: 'Nhỏ mắt',
        frequency: '4 lần/ngày',
        days: 14,
        quantity: 1,
        instructions: 'Nhỏ khi cảm thấy khô hoặc mỏi mắt.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Đo thị lực nhanh, bác sĩ tư vấn rất dễ hiểu.',
    },
  },
  {
    number: 11,
    demoTag: 'Lịch sử khám',
    reason: 'Thay băng, kiểm tra vết mổ ngoại khoa sau 7 ngày',
    doctor: 'BS-003',
    patient: 3,
    offset: -7,
    hour: 9,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    diagnosis: {
      code: 'Z48.0',
      name: 'Chăm sóc băng bó và vết khâu phẫu thuật',
    },
    clinicalNotes:
      'Vết mổ khô, mép vết thương liền tốt, không sưng đỏ hay rỉ dịch. Đã sát khuẩn và thay băng vô trùng.',
    patientAdvice:
      'Giữ vết thương khô thoáng, tránh vận động mạnh, quay lại cắt chỉ sau 5 ngày.',
    prescription: [
      {
        name: 'Paracetamol',
        strength: '500 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: 'Khi đau (tối đa 3 viên/ngày)',
        days: 3,
        quantity: 6,
        instructions: 'Uống cách nhau ít nhất 6 giờ nếu còn đau nhẹ.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Bác sĩ Bình thao tác nhẹ nhàng, hướng dẫn chăm sóc vết mổ kỹ.',
    },
  },
  {
    number: 12,
    demoTag: 'Lịch sử khám',
    reason: 'Ợ nóng, đầy bụng vùng thượng vị sau bữa tối',
    doctor: 'BS-001',
    patient: 0,
    offset: -7,
    hour: 14,
    minute: 30,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    diagnosis: {
      code: 'K21.9',
      name: 'Bệnh trào ngược dạ dày - thực quản không có viêm thực quản',
    },
    clinicalNotes:
      'Bụng mềm, ấn tức nhẹ thượng vị, không đề kháng thành bụng. Tiền sử trào ngược dạ dày đã xác nhận.',
    patientAdvice:
      'Không nằm ngay sau ăn ít nhất 2 giờ, hạn chế cà phê, đồ cay nóng và thức khuya.',
    prescription: [
      {
        name: 'Esomeprazole',
        strength: '20 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '1 lần/ngày',
        days: 14,
        quantity: 14,
        instructions: 'Uống trước bữa ăn sáng 30 phút.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Đặt lịch trực tuyến tiện lợi, không phải xếp hàng chờ lâu.',
    },
  },
  {
    number: 13,
    demoTag: 'Lịch sử khám',
    reason: 'Đau mỏi vùng thắt lưng sau khi ngồi làm việc lâu',
    doctor: 'BS-014',
    patient: 1,
    offset: -6,
    hour: 8,
    minute: 30,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'M54.5', name: 'Đau thắt lưng cơ năng' },
    clinicalNotes:
      'Co cứng nhẹ cơ cạnh sống thắt lưng, nghiệm pháp Lasègue âm tính hai bên, không tê lan chân.',
    patientAdvice:
      'Điều chỉnh tư thế ngồi, chườm ấm vùng lưng 15 phút mỗi tối, tránh bê vác nặng.',
    prescription: [
      {
        name: 'Meloxicam',
        strength: '7.5 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '1 lần/ngày',
        days: 5,
        quantity: 5,
        instructions: 'Uống sau ăn tối.',
      },
      {
        name: 'Eperisone',
        strength: '50 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '2 lần/ngày',
        days: 5,
        quantity: 10,
        instructions: 'Uống sau ăn sáng và tối.',
      },
    ],
  },
  {
    number: 14,
    demoTag: 'Lịch sử khám',
    reason: 'Đau rát họng, nuốt vướng và sốt nhẹ 37.8°C',
    doctor: 'BS-010',
    patient: 2,
    offset: -5,
    hour: 9,
    minute: 30,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    diagnosis: { code: 'J02.9', name: 'Viêm họng cấp không đặc hiệu' },
    clinicalNotes:
      'Thành sau họng sung huyết đỏ, amidan không có mủ, hạch cổ không sưng đau.',
    patientAdvice:
      'Súc họng nước muối ấm nhiều lần trong ngày, nghỉ ngơi và uống nhiều nước.',
    prescription: [
      {
        name: 'Paracetamol',
        strength: '500 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: 'Khi sốt > 38°C hoặc đau họng',
        days: 3,
        quantity: 6,
        instructions: 'Uống cách nhau tối thiểu 4–6 giờ.',
      },
    ],
    review: {
      doctorRating: 4,
      serviceRating: 5,
      comment: 'Thanh toán chuyển khoản QR rất nhanh, tự động xác nhận ngay.',
    },
  },
  {
    number: 15,
    demoTag: 'Lịch sử hủy lịch',
    reason: 'Khám tổng quát sức khỏe định kỳ',
    doctor: 'BS-001',
    patient: 4,
    offset: -5,
    hour: 15,
    minute: 30,
    status: 'CANCELLED',
    cancellationReason: 'Bận lịch công tác đột xuất, hủy trước giờ hẹn.',
  },
  {
    number: 16,
    demoTag: 'Lịch sử khám',
    reason: 'Khô da, bong vảy và ngứa vùng cổ tay hai bên',
    doctor: 'BS-012',
    patient: 5,
    offset: -4,
    hour: 10,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'L20.9', name: 'Viêm da cơ địa không đặc hiệu' },
    clinicalNotes:
      'Mảng hồng ban khô, tróc vảy mịn vùng cổ tay, không có dấu hiệu bội nhiễm.',
    patientAdvice:
      'Thoa kem dưỡng ẩm dịu nhẹ sau khi tắm, hạn chế tiếp xúc trực tiếp xà phòng có chất tẩy mạnh.',
    prescription: [
      {
        name: 'Desonide 0.05%',
        strength: '15 g',
        dose: 'Thoa lớp mỏng',
        route: 'Bôi ngoài da',
        frequency: '2 lần/ngày',
        days: 7,
        quantity: 1,
        instructions: 'Bôi vùng da tổn thương sau khi lau khô.',
      },
    ],
  },
  {
    number: 17,
    demoTag: 'Lịch sử hoàn tiền đủ (Tab Đã hoàn tiền)',
    reason: 'Khám tư vấn điều trị mụn và chăm sóc da',
    doctor: 'BS-012',
    patient: 6,
    offset: -4,
    hour: 15,
    status: 'CANCELLED',
    billing: 'REFUNDED',
    cancellationReason:
      'Bệnh nhân thay đổi lịch trình công tác, hủy lịch trước giờ khám.',
  },
  {
    number: 18,
    demoTag: 'Lịch sử khám + 3 CLS + Ảnh',
    reason:
      'Khám sức khỏe tổng quát định kỳ kèm xét nghiệm và chẩn đoán hình ảnh',
    doctor: 'BS-002',
    patient: 7,
    offset: -3,
    hour: 9,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    labs: 'COMPLETE',
    attachLabFile: true,
    diagnosis: { code: 'Z00.0', name: 'Khám sức khỏe tổng quát định kỳ' },
    clinicalNotes:
      'Thể trạng tốt, sinh hiệu ổn định. Công thức máu, siêu âm ổ bụng tổng quát và X-quang ngực thẳng đều trong giới hạn bình thường.',
    patientAdvice:
      'Duy trì lối sống lành mạnh, tập thể dục đều đặn và khám sức khỏe định kỳ mỗi 6–12 tháng.',
    prescription: [],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment:
        'Quy trình khám tổng quát và trả kết quả cận lâm sàng rất chuyên nghiệp, xem được trực tiếp trên cổng bệnh nhân.',
    },
  },
  {
    number: 19,
    demoTag: 'Lịch sử khám',
    reason: 'Cộm mắt, chảy nước mắt khi đi ngoài gió',
    doctor: 'BS-016',
    patient: 4,
    offset: -3,
    hour: 14,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'H04.1', name: 'Hội chứng khô mắt' },
    clinicalNotes:
      'Thời gian vỡ phim nước mắt (TBUT) giảm nhẹ, giác mạc trong, không dị vật.',
    patientAdvice:
      'Đeo kính chắn gió khi ra ngoài, bổ sung thực phẩm giàu Omega-3.',
    prescription: [
      {
        name: 'Natri hyaluronat 0.1%',
        strength: '5 ml',
        dose: '1 giọt/mắt',
        route: 'Nhỏ mắt',
        frequency: '3–4 lần/ngày',
        days: 14,
        quantity: 1,
        instructions: 'Đậy kín nắp sau khi sử dụng.',
      },
    ],
  },
  {
    number: 20,
    demoTag: 'Lịch sử khám',
    reason: 'Tái khám kiểm tra huyết áp sau 2 tuần dùng thuốc',
    doctor: 'BS-001',
    patient: 3,
    offset: -2,
    hour: 9,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    diagnosis: { code: 'I10', name: 'Tăng huyết áp vô căn (nguyên phát)' },
    clinicalNotes:
      'Huyết áp 125/80 mmHg, nhịp tim đều 72 lần/phút. Đáp ứng thuốc rất tốt, không phù cổ chân.',
    patientAdvice:
      'Giữ nguyên liều thuốc hiện tại, tái khám định kỳ sau 1 tháng.',
    prescription: [
      {
        name: 'Amlodipine',
        strength: '5 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '1 lần/ngày (buổi sáng)',
        days: 30,
        quantity: 30,
        instructions: 'Uống đều đặn mỗi sáng.',
      },
    ],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Huyết áp đã ổn định tốt, bác sĩ rất tận tâm.',
    },
  },
  {
    number: 21,
    demoTag: 'Lịch sử không đến',
    reason: 'Đo khúc xạ kiểm tra độ kính định kỳ',
    doctor: 'BS-015',
    patient: 2,
    offset: -2,
    hour: 8,
    status: 'NO_SHOW',
  },
  {
    number: 22,
    demoTag: 'Lịch sử khám',
    reason: 'Khám phụ khoa định kỳ 6 tháng',
    doctor: 'BS-007',
    patient: 6,
    offset: -2,
    hour: 10,
    minute: 30,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'Z01.4', name: 'Khám phụ khoa định kỳ' },
    clinicalNotes:
      'Khám lâm sàng bình thường, không ghi nhận bất thường viêm nhiễm.',
    patientAdvice: 'Duy trì khám phụ khoa định kỳ mỗi 6–12 tháng.',
    prescription: [],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Phòng khám kín đáo, bác sĩ tư vấn rất nhẹ nhàng.',
    },
  },
  {
    number: 23,
    demoTag: 'Lịch sử (chưa đánh giá — demo đánh giá)',
    reason: 'Tái khám kiểm tra sau đợt điều trị viêm xoang',
    doctor: 'BS-009',
    patient: 0,
    offset: -1,
    hour: 9,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    diagnosis: { code: 'J01.9', name: 'Viêm xoang cấp (đang hồi phục)' },
    clinicalNotes:
      'Niêm mạc mũi thông thoáng, hết dịch nhầy khe giữa, bệnh nhân hết đau đầu và nghẹt mũi.',
    patientAdvice: 'Tiếp tục vệ sinh mũi bằng nước muối sinh lý thêm 1 tuần.',
    prescription: [],
  },
  {
    number: 24,
    demoTag: 'Lịch sử chuyển khoa hoàn tất (2 chuyên khoa)',
    reason: 'Ù tai và đau đầu vùng thái dương, phối hợp khám chuyên khoa sâu',
    doctor: 'BS-010',
    patient: 1,
    offset: -1,
    hour: 10,
    status: 'COMPLETED',
    billing: 'PAID_CASH',
    diagnosis: { code: 'H93.1', name: 'Ù tai hai bên' },
    clinicalNotes:
      'Màng nhĩ hai bên nguyên vẹn. Đã chuyển hội chẩn cùng TS.BS Đỗ Đức Khang đánh giá chuyên sâu Tai Mũi Họng.',
    patientAdvice:
      'Nghỉ ngơi hợp lý, tránh tiếng ồn lớn và theo dõi triệu chứng.',
    prescription: [
      {
        name: 'Betahistine',
        strength: '16 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: '2 lần/ngày',
        days: 7,
        quantity: 14,
        instructions: 'Uống sau ăn sáng và tối.',
      },
    ],
  },
  {
    number: 25,
    demoTag: 'Lịch sử khám',
    reason: 'Cắt chỉ vết khâu phần mềm cẳng tay',
    doctor: 'BS-004',
    patient: 4,
    offset: -1,
    hour: 14,
    status: 'COMPLETED',
    billing: 'PAID_SEPAY',
    diagnosis: {
      code: 'Z48.0',
      name: 'Cắt chỉ vết khâu sau điều trị ngoại khoa',
    },
    clinicalNotes:
      'Vết thương liền tốt, đã cắt toàn bộ chỉ khâu an toàn, sát khuẩn và băng nhẹ.',
    patientAdvice:
      'Tránh ngâm nước vùng vết thương trong 24 giờ đầu sau cắt chỉ.',
    prescription: [],
    review: {
      doctorRating: 5,
      serviceRating: 5,
      comment: 'Cắt chỉ rất nhanh và không đau.',
    },
  },
  {
    number: 26,
    demoTag: 'Ngoại lệ: Yêu cầu hoàn tiền chờ lễ tân duyệt',
    reason: 'Khám điều trị mụn trứng cá vùng má',
    doctor: 'BS-011',
    patient: 7,
    offset: -1,
    hour: 15,
    status: 'COMPLETED',
    billing: 'REFUND_REQUESTED',
    diagnosis: { code: 'L70.0', name: 'Mụn trứng cá thông thường' },
    clinicalNotes:
      'Mụn viêm nhẹ vùng má, đã tư vấn phác đồ chăm sóc da và kê thuốc bôi.',
    patientAdvice: 'Rửa mặt dịu nhẹ 2 lần/ngày, chống nắng đầy đủ.',
    prescription: [
      {
        name: 'Adapalene 0.1%',
        strength: '15 g',
        dose: 'Chấm mỏng vùng mụn',
        route: 'Bôi ngoài da',
        frequency: '1 lần/ngày (buổi tối)',
        days: 14,
        quantity: 1,
        instructions:
          'Bôi buổi tối trước khi ngủ, tránh vùng mắt và khóe miệng.',
      },
    ],
  },

  // --------------------------------------------------------------------------
  // B. TODAY'S HAPPY-PATH WORKFLOW (offset: 0, strictly 1 appointment/patient)
  // --------------------------------------------------------------------------
  {
    number: 28,
    demoTag: 'Tab Lễ tân: Quá hạn check-in sáng nay (NO_SHOW)',
    reason: 'Khám đau họng nhẹ và kiểm tra tai mũi họng',
    doctor: 'BS-010',
    patient: 8, // BN-0010
    offset: 0,
    hour: 8,
    status: 'NO_SHOW',
  },
  {
    number: 29,
    demoTag: 'Happy Path 1 vòng: Chờ lễ tân check-in (BN-0001)',
    reason: 'Khám kiểm tra đau đầu nhẹ và mệt mỏi gần đây',
    doctor: 'BS-001',
    patient: 0,
    offset: 0,
    hour: 14,
    status: 'SCHEDULED',
  },
  {
    number: 30,
    demoTag: 'Tab Hàng chờ: Đã gọi vào phòng (CALLED)',
    reason: 'Khám tư vấn sức khỏe phụ khoa định kỳ',
    doctor: 'BS-007',
    patient: 9, // BN-0011
    offset: 0,
    hour: 10,
    status: 'CALLED',
  },
  {
    number: 31,
    demoTag: 'Khách vãng lai tiếp nhận trực tiếp',
    reason: 'Khám ho nhẹ kéo dài 3 ngày, kiểm tra hô hấp',
    doctor: 'BS-005',
    patient: 10, // BN-0009 walk-in (last item in patients array)
    offset: 0,
    hour: 9,
    minute: 30,
    status: 'CHECKED_IN',
    source: 'WALK_IN',
  },
  {
    number: 32,
    demoTag: 'Demo Hàng chờ: Đang chờ bác sĩ gọi (có tiền sử chờ xác nhận)',
    reason: 'Khám đau vùng thượng vị và kiểm tra dị ứng thực phẩm',
    doctor: 'BS-001',
    patient: 4,
    offset: 0,
    hour: 10,
    status: 'WAITING',
  },
  {
    number: 34,
    demoTag: 'Demo Bác sĩ: Đang khám (đã có kết quả HbA1c)',
    reason: 'Tái khám đái tháo đường, đối chiếu kết quả HbA1c',
    doctor: 'BS-002',
    patient: 1,
    offset: 0,
    hour: 9,
    status: 'IN_CONSULTATION',
    labs: 'HBA1C',
    diagnosis: {
      code: 'E11.9',
      name: 'Đái tháo đường type 2 đang theo dõi',
    },
    clinicalNotes:
      'Bệnh nhân không khát nhiều hay sụt cân. Kết quả HbA1c mới trả về đạt ngưỡng kiểm soát tốt.',
    patientAdvice: 'Tiếp tục duy trì phác đồ và chế độ ăn hiện tại.',
  },
  {
    number: 36,
    demoTag: 'Chờ tiếp nhận chỉ định ở 3 phòng CLS',
    reason: 'Mệt mỏi kéo dài, ăn ngủ kém, muốn khám tổng quát',
    doctor: 'BS-001',
    patient: 7,
    offset: 0,
    hour: 9,
    status: 'WAITING_LAB',
    labs: 'WAITING',
    diagnosis: { code: 'R53', name: 'Mệt mỏi chưa rõ nguyên nhân' },
    clinicalNotes:
      'Bệnh nhân mệt mỏi khoảng 1 tuần, ăn ngủ kém. Đã chỉ định bộ CLS cơ bản để tầm soát.',
  },
  {
    number: 37,
    demoTag: 'Demo Bác sĩ: CLS đã trả đủ kết quả, chờ khám tiếp',
    reason: 'Khám tổng quát và tầm soát cận lâm sàng',
    doctor: 'BS-004',
    patient: 3,
    offset: 0,
    hour: 11,
    status: 'WAITING_LAB',
    labs: 'COMPLETE',
    attachLabFile: true,
    diagnosis: { code: 'Z00.0', name: 'Khám tầm soát sức khỏe tổng quát' },
    clinicalNotes:
      'Đã nhận đủ kết quả từ 3 phòng CLS, mời bệnh nhân quay lại phòng khám để bác sĩ kết luận.',
  },
  {
    number: 38,
    demoTag: 'Hóa đơn chờ thanh toán (Tiền mặt / SePay)',
    reason: 'Đau đầu vùng thái dương khi làm việc căng thẳng',
    doctor: 'BS-013',
    patient: 2,
    offset: 0,
    hour: 9,
    minute: 30,
    status: 'WAITING_PAYMENT',
    billing: 'UNPAID',
    diagnosis: { code: 'G44.2', name: 'Đau đầu do căng thẳng' },
    clinicalNotes:
      'Khám thần kinh không ghi nhận dấu hiệu khu trú, huyết áp 118/75 mmHg.',
    patientAdvice: 'Nghỉ ngơi hợp lý, giảm thời gian nhìn màn hình liên tục.',
    prescription: [
      {
        name: 'Paracetamol',
        strength: '500 mg',
        dose: '1 viên',
        route: 'Uống',
        frequency: 'Khi đau đầu (tối đa 3 viên/ngày)',
        days: 3,
        quantity: 6,
        instructions: 'Uống sau ăn, cách nhau ít nhất 6 giờ.',
      },
    ],
  },
  {
    number: 39,
    demoTag: 'Demo Lễ tân: Khám xong, chờ lập hóa đơn',
    reason: 'Khám tư vấn tiêu hóa và dinh dưỡng',
    doctor: 'BS-006',
    patient: 5,
    offset: 0,
    hour: 10,
    status: 'WAITING_PAYMENT',
    diagnosis: { code: 'K30', name: 'Rối loạn tiêu hóa chức năng' },
    clinicalNotes:
      'Bụng mềm, không sốt, không nôn ói. Tư vấn chế độ ăn dễ tiêu và bổ sung men vi sinh.',
    patientAdvice: 'Ăn chín uống sôi, chia nhỏ bữa ăn trong ngày.',
    prescription: [
      {
        name: 'Men vi sinh Enterogermina',
        strength: '2 tỷ bào tử/5 ml',
        dose: '1 ống',
        route: 'Uống',
        frequency: '2 lần/ngày',
        days: 5,
        quantity: 10,
        instructions: 'Lắc đều trước khi uống.',
      },
    ],
  },
  {
    number: 40,
    demoTag: 'Chuyển khoa Mắt -> Tai Mũi Họng (đã có lượt chờ)',
    reason: 'Đau nhức vùng hốc mắt kèm nghẹt mũi nhiều ngày',
    doctor: 'BS-015',
    patient: 6,
    offset: 0,
    hour: 9,
    status: 'IN_CONSULTATION',
    diagnosis: { code: 'H57.1', name: 'Đau vùng hốc mắt' },
    clinicalNotes:
      'Khám nhãn cầu và thị lực bình thường, nghi ngờ đau lan từ viêm xoang — chuyển hội chẩn phòng Tai Mũi Họng P105.',
  },

  // --------------------------------------------------------------------------
  // C. UPCOMING HAPPY-PATH APPOINTMENTS (+2 to +3 days; +1 kept free for after-hours rollover)
  // --------------------------------------------------------------------------
  {
    number: 42,
    demoTag: 'Lịch sắp tới (+2 ngày)',
    reason: 'Khám tư vấn tiêu hóa và dinh dưỡng định kỳ',
    doctor: 'BS-006',
    patient: 3,
    offset: 2,
    hour: 10,
    status: 'SCHEDULED',
  },
  {
    number: 43,
    demoTag: 'Demo Bệnh nhân: Lịch sắp tới để đổi lịch / hủy lịch',
    reason: 'Tái khám kiểm tra trào ngược dạ dày',
    doctor: 'BS-001',
    patient: 0,
    offset: 2,
    hour: 9,
    status: 'SCHEDULED',
  },
  {
    number: 44,
    demoTag: 'Lịch hẹn đặt qua Trợ lý AI',
    reason: 'Ho khan kéo dài sau đợt cảm lạnh tuần trước',
    doctor: 'BS-005',
    patient: 5,
    offset: 2,
    hour: 10,
    status: 'SCHEDULED',
    source: 'AI_ASSISTANT',
  },
  {
    number: 45,
    demoTag: 'Lịch hẹn sắp tới',
    reason: 'Khám kiểm tra đau mỏi vai gáy',
    doctor: 'BS-013',
    patient: 2,
    offset: 3,
    hour: 14,
    status: 'SCHEDULED',
  },
  {
    number: 46,
    demoTag: 'Ngoại lệ Admin: Bác sĩ nghỉ, chờ đề xuất bác sĩ thay thế',
    reason: 'Khám ngoại khoa kiểm tra vùng bụng',
    doctor: 'BS-003',
    patient: 1,
    offset: 3,
    hour: 9,
    status: 'SCHEDULED',
    pendingResolution: true,
  },
  {
    number: 47,
    demoTag: 'Ngoại lệ Bệnh nhân: Đã đề xuất BS-004 thay thế, chờ xác nhận',
    reason: 'Tư vấn chăm sóc vết thương ngoại khoa',
    doctor: 'BS-003',
    patient: 0,
    offset: 4,
    hour: 9,
    status: 'SCHEDULED',
    pendingResolution: true,
  },
  {
    number: 48,
    demoTag: 'Ngoại lệ đã xử lý: Đã đồng ý chuyển sang BS-004',
    reason: 'Tái khám sau tiểu phẫu ngoại khoa',
    doctor: 'BS-004',
    patient: 3,
    offset: 6,
    hour: 9,
    status: 'SCHEDULED',
  },
];

// ============================================================================
// Table cleanup (identical safety guards to seed-clean.ts)
// ============================================================================

async function clearBusinessTables(
  tx: Prisma.TransactionClient,
  schema: string,
): Promise<void> {
  const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const table = (name: string) => `${quote(schema)}.${quote(name)}`;
  const tables = [
    'roles',
    'permissions',
    'info_permissions',
    'users',
    'patients',
    'patient_medical_records',
    'specialties',
    'doctors',
    'doctor_schedules',
    'staff_work_schedules',
    'leave_requests',
    'leave_request_schedules',
    'appointment_slots',
    'appointments',
    'care_sessions',
    'schedule_exceptions',
    'schedule_reassignments',
    'consultations',
    'diagnoses',
    'internal_referrals',
    'invoices',
    'payment_transactions',
    'reviews',
    'notifications',
    'audit_logs',
    'ai_conversation_logs',
    'user_auth_identities',
    'auth_sessions',
  ].map(table);
  assert.equal(
    tables.length,
    Object.keys(Prisma.ModelName).length,
    'Update the demo seed table list for the current schema.',
  );
  await tx.$executeRawUnsafe(
    `ALTER TABLE ${table('audit_logs')} DISABLE TRIGGER USER`,
  );
  try {
    await tx.$executeRawUnsafe(
      `TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY`,
    );
  } finally {
    await tx.$executeRawUnsafe(
      `ALTER TABLE ${table('audit_logs')} ENABLE TRIGGER USER`,
    );
  }
}

function realisticLabResult(serviceCode: string): string {
  switch (serviceCode) {
    case 'LAB-CBC':
      return 'WBC: 6.8 G/L (bình thường); RBC: 4.7 T/L; HGB: 142 g/L; PLT: 245 G/L. Công thức máu trong giới hạn bình thường.';
    case 'LAB-HBA1C':
      return 'HbA1c: 6.7% (mục tiêu < 7.0%). Đường huyết trung bình 3 tháng được kiểm soát ổn định.';
    case 'US-ABDOMEN':
      return 'Gan kích thước bình thường, nhu mô đồng nhất. Túi mật không sỏi, tụy - lách - hai thận không ghi nhận bất thường.';
    case 'US-PREGNANCY':
      return 'Một thai sống trong tử cung tương ứng 22 tuần, tim thai đều 148 lần/phút, nước ối bình thường, bánh nhau bám mặt sau.';
    case 'XRAY-CHEST':
      return 'Phổi hai bên sáng đều, không thấy tổn thương nhu mô. Bóng tim không to, góc sườn hoành hai bên nhọn.';
    case 'XRAY-JOINT':
      return 'Khớp gối phải hẹp nhẹ khe khớp khoang trong, gai xương nhỏ bờ khớp, không thấy hình ảnh gãy xương hay tràn dịch nhiều.';
    case 'LAB-URIC':
      return 'Acid uric máu: 340 µmol/L (trong giới hạn bình thường), chưa ghi nhận tăng acid uric.';
    default:
      return 'Kết quả cận lâm sàng trong giới hạn bình thường.';
  }
}

// ============================================================================
// Main Seed Execution
// ============================================================================

async function seedDemo(): Promise<void> {
  const allowRemote = process.env.ALLOW_REMOTE_DEMO_SEED === 'true';
  assert.ok(
    process.env.NODE_ENV !== 'production' || allowRemote,
    'Không chạy dữ liệu demo trên môi trường production (đặt ALLOW_REMOTE_DEMO_SEED=true nếu chủ động seed DB demo).',
  );
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is required');
  const url = new URL(process.env.DATABASE_URL);
  const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(
    url.hostname,
  );
  assert.ok(
    isLocalHost || allowRemote,
    'Seed demo mặc định chỉ chạy trên PostgreSQL local. Đặt ALLOW_REMOTE_DEMO_SEED=true nếu bạn muốn seed lên DB cloud.',
  );
  const schema = url.searchParams.get('schema') || 'public';
  const portPart = url.port ? `:${url.port}` : '';
  console.log(
    `[SEED DEMO] DB ${isLocalHost ? 'local' : 'remote'} ${url.hostname}${portPart}/${url.pathname.slice(1)} (schema: ${schema})`,
  );
  console.log(
    `[SEED DEMO] Mốc thời gian chạy seed: ${SEED_NOW.toISOString()} | Ngày phòng khám: ${clinicDateStr(0)} (Asia/Ho_Chi_Minh)`,
  );
  console.log(
    `[SEED DEMO] Dải dữ liệu: quá khứ ${clinicDateStr(-HISTORY_DAYS)} → hôm nay ${clinicDateStr(0)} → tương lai ${clinicDateStr(FUTURE_DAYS)}`,
  );

  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url.toString() }, { schema }),
  });
  const passwordHash = await hash(DEFAULT_PASSWORD, 10);
  const fileStore = new DiagnosticResultFilesService();
  const storedFiles: { id: string; mimeType: string }[] = [];
  const accountCreatedAt = clinicDateTime(-HISTORY_DAYS - 15, 8, 0);

  try {
    await client.$transaction(
      async (prisma) => {
        await prisma.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('MEDICONNECT_SEED_DEMO'))::text`;
        await clearBusinessTables(prisma, schema);
        await seedRbac(prisma);
        console.log(
          '1/6 Đã dọn DB và khởi tạo toàn bộ vai trò & phân quyền RBAC.',
        );

        const roleIds = new Map(
          (await prisma.role.findMany()).map((role) => [role.name, role.id]),
        );

        const createUser = (
          person: { fullName: string; phone: string },
          role: RoleEnum,
          status: UserStatus = 'ACTIVE',
        ) =>
          prisma.user.create({
            data: {
              fullName: person.fullName,
              email: toEmail(person.fullName),
              phone: normalizePhone(person.phone) as string,
              passwordHash,
              passwordChangedAt: accountCreatedAt,
              roleId: roleIds.get(role)!,
              status,
              emailVerifiedAt:
                status === 'PENDING_VERIFICATION' ? null : accountCreatedAt,
              phoneVerifiedAt:
                status === 'PENDING_VERIFICATION' ? null : accountCreatedAt,
              createdAt: accountCreatedAt,
            },
          });

        const admins: User[] = [];
        for (const person of ADMINS)
          admins.push(await createUser(person, RoleEnum.ADMIN));
        const receptionists: User[] = [];
        for (const person of RECEPTIONISTS)
          receptionists.push(await createUser(person, RoleEnum.RECEPTIONIST));
        const admin = admins[0];
        const receptionist = receptionists[0];

        const doctors: (Doctor & { user: User; room: Specialty })[] = [];
        for (const specialty of SPECIALTIES) {
          const room = await prisma.specialty.create({
            data: {
              code: specialty.code,
              name: specialty.name,
              roomCode: specialty.roomCode,
              description: specialty.description,
              consultationFee: specialty.consultationFee,
              createdAt: accountCreatedAt,
            },
          });
          for (const definition of specialty.doctors) {
            const user = await createUser(definition, RoleEnum.DOCTOR);
            const doctor = await prisma.doctor.create({
              data: {
                userId: user.id,
                specialtyId: room.id,
                doctorCode: definition.doctorCode,
                licenseNumber: definition.licenseNumber,
                academicTitle: definition.academicTitle,
                qualification: definition.qualification,
                bio: definition.bio,
                createdAt: accountCreatedAt,
              },
            });
            doctors.push({ ...doctor, user, room });
          }
        }

        for (const definition of DIAGNOSTIC_DOCTORS) {
          const roomDefinition = DIAGNOSTIC_ROOMS.find(
            (room) => room.code === definition.specialtyCode,
          )!;
          const room = await prisma.specialty.create({
            data: {
              ...roomDefinition,
              type: 'PARACLINICAL',
              createdAt: accountCreatedAt,
            },
          });
          const user = await createUser(definition, RoleEnum.DOCTOR);
          const doctor = await prisma.doctor.create({
            data: {
              userId: user.id,
              specialtyId: room.id,
              doctorCode: definition.doctorCode,
              licenseNumber: `CCHN-CLS-${definition.doctorCode}`,
              qualification: 'BS.CKI',
              bio: room.description,
              createdAt: accountCreatedAt,
            },
          });
          doctors.push({ ...doctor, user, room });
        }

        const patients: Patient[] = [];
        for (const definition of PATIENTS) {
          const user = await createUser(definition, RoleEnum.PATIENT);
          patients.push(
            await prisma.patient.create({
              data: {
                ...definition,
                userId: user.id,
                phone: user.phone,
                email: user.email,
                emergencyContactPhone: normalizePhone(
                  definition.emergencyContactPhone,
                ) as string,
                createdAt: accountCreatedAt,
              },
            }),
          );
        }
        // Walk-in patient without portal account (index 10)
        patients.push(
          await prisma.patient.create({
            data: {
              patientCode: 'BN-0009',
              fullName: 'Nguyễn Văn Toàn',
              phone: normalizePhone('0905400009') as string,
              gender: 'MALE',
              dateOfBirth: new Date('1990-04-02T00:00:00.000Z'),
              createdAt: clinicDateTime(0, 9, 15),
            },
          }),
        );
        // Non-active patient accounts for Admin user-status tabs (realistic names)
        await createUser(
          { fullName: 'Lê Văn Khải', phone: '0905400010' },
          RoleEnum.PATIENT,
          'PENDING_VERIFICATION',
        );
        await createUser(
          { fullName: 'Trần Quốc Đạt', phone: '0905400011' },
          RoleEnum.PATIENT,
          'LOCKED',
        );

        await prisma.patientMedicalRecord.createMany({
          data: [
            {
              patientId: patients[0].id,
              recordType: 'ALLERGY',
              name: 'Penicillin',
              description: 'Phát ban nhẹ khi dùng nhóm kháng sinh beta-lactam.',
              reaction: 'Nổi mề đay',
              severity: 'MODERATE',
              status: 'CONFIRMED',
              createdBy: patients[0].userId,
              confirmedBy: doctors[0].id,
              confirmedAt: clinicDateTime(-13, 10, 10),
              createdAt: clinicDateTime(-14, 9, 0),
            },
            {
              patientId: patients[0].id,
              recordType: 'MEDICAL_HISTORY',
              name: 'Trào ngược dạ dày thực quản',
              description:
                'Đang theo dõi định kỳ tại chuyên khoa Nội tổng quát.',
              status: 'CONFIRMED',
              confirmedBy: doctors[0].id,
              confirmedAt: clinicDateTime(-7, 14, 40),
              createdAt: clinicDateTime(-14, 9, 5),
            },
            {
              patientId: patients[1].id,
              recordType: 'MEDICAL_HISTORY',
              name: 'Đái tháo đường type 2',
              description: 'Kiểm soát tốt bằng Metformin 500mg và chế độ ăn.',
              status: 'CONFIRMED',
              confirmedBy: doctors[1].id,
              confirmedAt: clinicDateTime(-10, 8, 45),
              createdAt: clinicDateTime(-14, 10, 0),
            },
            {
              patientId: patients[3].id,
              recordType: 'MEDICAL_HISTORY',
              name: 'Tăng huyết áp nguyên phát',
              description: 'Duy trì Amlodipine 5mg buổi sáng.',
              status: 'CONFIRMED',
              confirmedBy: doctors[0].id,
              confirmedAt: clinicDateTime(-14, 9, 15),
              createdAt: clinicDateTime(-14, 8, 30),
            },
            {
              patientId: patients[4].id,
              recordType: 'ALLERGY',
              name: 'Hải sản giáp xác (tôm, cua)',
              reaction: 'Ngứa, nổi mẩn đỏ',
              severity: 'MILD',
              status: 'PENDING_CONFIRMATION',
              createdBy: patients[4].userId,
              createdAt: clinicDateTime(-1, 18, 0),
            },
            {
              patientId: patients[4].id,
              recordType: 'MEDICAL_HISTORY',
              name: 'Tiền sử phẫu thuật ruột thừa (2018)',
              status: 'PENDING_CONFIRMATION',
              createdBy: patients[4].userId,
              createdAt: clinicDateTime(-1, 18, 5),
            },
          ],
        });
        console.log(
          '2/6 Đã tạo tài khoản nhân sự, 11 chuyên khoa/phòng CLS, 19 bác sĩ và hồ sơ bệnh nhân.',
        );

        // --------------------------------------------------------------------
        // Work Schedules & Appointment Slots (-14 to +14 days)
        // --------------------------------------------------------------------
        const schedulePublishedAt = clinicDateTime(-HISTORY_DAYS, 7, 30);
        const staffSchedules: Prisma.StaffWorkScheduleCreateManyInput[] = [];
        for (const user of [
          ...doctors.map((doctor) => doctor.user),
          ...receptionists,
        ]) {
          const isDoctor = doctors.some((doctor) => doctor.userId === user.id);
          for (let dayOfWeek = 1; dayOfWeek <= 7; dayOfWeek++) {
            for (const [start, end] of [
              [8, 12],
              [13, 18],
            ]) {
              staffSchedules.push({
                id: randomUUID(),
                staffUserId: user.id,
                staffType: isDoctor ? 'DOCTOR' : 'RECEPTIONIST',
                startsAt: new Date(Date.UTC(2026, 0, 4 + dayOfWeek, start - 7)),
                endsAt: new Date(Date.UTC(2026, 0, 4 + dayOfWeek, end - 7)),
                dayOfWeek,
                effectiveFrom: clinicDateOnly(-HISTORY_DAYS),
                isRecurring: true,
                scheduleType: 'REGULAR',
                status: 'PUBLISHED',
                createdBy: admin.id,
                publishedAt: schedulePublishedAt,
                slotDurationMinutes: isDoctor ? 30 : null,
                createdAt: schedulePublishedAt,
              });
            }
          }
        }
        await prisma.staffWorkSchedule.createMany({ data: staffSchedules });

        const schedules: Prisma.DoctorScheduleCreateManyInput[] = [];
        const slots: Prisma.AppointmentSlotCreateManyInput[] = [];
        const slotMap = new Map<
          string,
          { id: string; startsAt: Date; endsAt: Date; doctorScheduleId: string }
        >();
        for (let offset = -HISTORY_DAYS; offset <= FUTURE_DAYS; offset++) {
          for (const doctor of doctors.filter(
            (entry) => entry.room.type === 'CLINICAL',
          )) {
            for (const [start, end] of [
              [8, 12],
              [13, 18],
            ]) {
              const scheduleId = randomUUID();
              schedules.push({
                id: scheduleId,
                doctorId: doctor.id,
                startsAt: clinicDateTime(offset, start),
                endsAt: clinicDateTime(offset, end),
                scheduleType: 'REGULAR',
                status: 'PUBLISHED',
                slotDurationMinutes: 30,
                createdBy: admin.id,
                publishedAt: schedulePublishedAt,
                createdAt: schedulePublishedAt,
              });
              for (let minute = start * 60; minute < end * 60; minute += 30) {
                const startsAt = clinicDateTime(
                  offset,
                  Math.floor(minute / 60),
                  minute % 60,
                );
                const slot = {
                  id: randomUUID(),
                  doctorScheduleId: scheduleId,
                  startsAt,
                  endsAt: shiftMinutes(startsAt, 30),
                  createdAt: schedulePublishedAt,
                };
                slots.push(slot);
                slotMap.set(
                  `${doctor.doctorCode}:${offset}:${Math.floor(minute / 60)}:${minute % 60}`,
                  slot,
                );
              }
            }
          }
        }
        await prisma.doctorSchedule.createMany({ data: schedules });
        await prisma.appointmentSlot.createMany({ data: slots });

        // 1 Draft shift schedule in future for Admin publish demo
        const draftDoctor = doctors.find((d) => d.doctorCode === 'BS-014')!;
        await prisma.staffWorkSchedule.create({
          data: {
            staffUserId: draftDoctor.userId,
            staffType: 'DOCTOR',
            startsAt: clinicDateTime(FUTURE_DAYS + 1, 8),
            endsAt: clinicDateTime(FUTURE_DAYS + 1, 12),
            scheduleType: 'SHIFT',
            status: 'DRAFT',
            isRecurring: false,
            createdBy: admin.id,
            slotDurationMinutes: 30,
            createdAt: SEED_NOW,
          },
        });
        await prisma.doctorSchedule.create({
          data: {
            doctorId: draftDoctor.id,
            startsAt: clinicDateTime(FUTURE_DAYS + 1, 8),
            endsAt: clinicDateTime(FUTURE_DAYS + 1, 12),
            scheduleType: 'SHIFT',
            status: 'DRAFT',
            slotDurationMinutes: 30,
            createdBy: admin.id,
            createdAt: SEED_NOW,
          },
        });

        const slotFor = (
          doctor: string,
          offset: number,
          hour: number,
          minute = 0,
        ) => {
          const slot = slotMap.get(`${doctor}:${offset}:${hour}:${minute}`);
          assert.ok(slot, `Missing slot ${doctor}:${offset}:${hour}:${minute}`);
          return slot;
        };

        // Dynamic slot timeline relative to SEED_NOW so no past slot is ever active/pending
        const clinicTimeline: {
          offset: number;
          hour: number;
          minute: number;
          startsAt: Date;
          endsAt: Date;
        }[] = [];
        for (const offset of [0, 1]) {
          for (const [start, end] of [
            [8, 12],
            [13, 18],
          ]) {
            for (let m = start * 60; m < end * 60; m += 30) {
              const hour = Math.floor(m / 60);
              const minute = m % 60;
              const startsAt = clinicDateTime(offset, hour, minute);
              clinicTimeline.push({
                offset,
                hour,
                minute,
                startsAt,
                endsAt: shiftMinutes(startsAt, 30),
              });
            }
          }
        }
        const endedToday = clinicTimeline.filter(
          (s) => s.offset === 0 && s.endsAt <= SEED_NOW,
        );
        const lastEnded = endedToday[endedToday.length - 1];
        const recentEnded =
          lastEnded && lastEnded.startsAt >= shiftMinutes(SEED_NOW, -60)
            ? lastEnded
            : null;
        const currentOrNext =
          clinicTimeline.find((s) => s.endsAt > SEED_NOW) ??
          clinicTimeline[clinicTimeline.length - 1];
        const upcomingSlots = clinicTimeline.filter(
          (s) => s.startsAt > SEED_NOW,
        );
        const usedDoctorSlots = new Set<string>();
        const pickSlot = (
          doctorCode: string,
          candidates: typeof clinicTimeline,
        ) => {
          for (const candidate of candidates) {
            const key = `${doctorCode}:${candidate.offset}:${candidate.hour}:${candidate.minute}`;
            if (!usedDoctorSlots.has(key)) {
              usedDoctorSlots.add(key);
              return candidate;
            }
          }
          throw new Error(`No available demo slot for ${doctorCode}`);
        };
        const resolvedCaseTimings = new Map<
          number,
          { offset: number; hour: number; minute: number }
        >();
        console.log(
          `3/6 Đã tạo lịch làm việc và khung giờ khám từ ${clinicDateStr(-HISTORY_DAYS)} đến ${clinicDateStr(FUTURE_DAYS)}.`,
        );

        // --------------------------------------------------------------------
        // Helpers for Diagnostic Orders & Billing
        // --------------------------------------------------------------------
        const makeLabs = async (
          scenario: DemoCase,
          baseTime: Date,
        ): Promise<Record<string, unknown>> => {
          const serviceCodes =
            scenario.labs === 'HBA1C'
              ? ['LAB-HBA1C']
              : scenario.labs === 'US_PREGNANCY'
                ? ['US-PREGNANCY']
                : scenario.labs === 'JOINT_PANEL'
                  ? ['XRAY-JOINT', 'LAB-URIC']
                  : ['LAB-CBC', 'US-ABDOMEN', 'XRAY-CHEST'];

          const orderedAt = clampToNow(shiftMinutes(baseTime, 5));
          const receivedAt = clampToNow(shiftMinutes(baseTime, 10));
          const completedAt = clampToNow(shiftMinutes(baseTime, 22));

          const orders = serviceCodes.map((code) => {
            const service = findDiagnosticService(code)!;
            const doctor = doctors.find(
              (entry) => entry.room.code === service.roomCode,
            )!;
            const status =
              scenario.labs === 'WAITING' ? 'WAITING' : 'COMPLETED';
            return {
              orderRef: `CLS-2026-${String(scenario.number).padStart(4, '0')}-${code}`,
              serviceCode: code,
              service: service.name,
              category: service.category,
              performingSpecialtyId: doctor.specialtyId,
              performingRoom: doctor.room.roomCode,
              performingRoomName: doctor.room.name,
              purpose: scenario.reason,
              instructions:
                'Đối chiếu đúng họ tên và mã bệnh nhân trước khi thực hiện.',
              orderedAt: orderedAt.toISOString(),
              status,
              ...(status === 'COMPLETED'
                ? {
                    receivedBy: doctor.userId,
                    receivedByName: doctor.user.fullName,
                    receivedAt: receivedAt.toISOString(),
                    completedAt: completedAt.toISOString(),
                  }
                : {}),
            };
          });

          const resultFiles = [];
          if (scenario.attachLabFile) {
            const buffer = Buffer.from(
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==',
              'base64',
            );
            const file = await fileStore.store({
              buffer,
              size: buffer.length,
              mimetype: 'image/png',
              originalname: `ket-qua-cls-${scenario.number}.png`,
            });
            storedFiles.push(file);
            resultFiles.push({
              ...file,
              orderRef: orders[orders.length - 1].orderRef,
            });
          }

          return {
            reason: `Chỉ định cận lâm sàng hỗ trợ chẩn đoán: ${scenario.reason}`,
            notes: 'Trả kết quả trực tiếp trên hệ thống cho bác sĩ lâm sàng.',
            orders,
            resultFiles,
            results: orders
              .filter((order) => order.status === 'COMPLETED')
              .map((order) => {
                const doctor = doctors.find(
                  (entry) => entry.specialtyId === order.performingSpecialtyId,
                )!;
                return {
                  orderRef: order.orderRef,
                  result: realisticLabResult(order.serviceCode),
                  source: `${doctor.room.name} (${doctor.room.roomCode})`,
                  recordedBy: doctor.userId,
                  recordedByName: doctor.user.fullName,
                  returnedAt: order.completedAt!,
                };
              }),
          };
        };

        const billConsultation = async (
          scenario: DemoCase,
          appointmentId: string,
          consultationId: string,
          doctor: (typeof doctors)[number],
          completedAt: Date,
          suffix = '',
        ) => {
          const total = Number(doctor.room.consultationFee);
          const refunded = scenario.billing === 'REFUNDED';
          const requested = scenario.billing === 'REFUND_REQUESTED';
          const invoiceCreatedAt = clampToNow(shiftMinutes(completedAt, 2));
          const paymentOccurredAt = clampToNow(shiftMinutes(completedAt, 5));

          const invoice = await prisma.invoice.create({
            data: {
              invoiceCode: `MDC${(scenario.number * 2 + (suffix ? 1 : 0))
                .toString(16)
                .toUpperCase()
                .padStart(24, '0')}`,
              appointmentId,
              consultationId,
              totalAmount: total,
              status: refunded ? 'VOID' : 'OPEN',
              createdAt: invoiceCreatedAt,
              chargeDetails: [
                {
                  code: 'CONSULTATION_FEE',
                  specialtyId: doctor.specialtyId,
                  specialtyName: doctor.room.name,
                  quantity: 1,
                  unitPrice: String(total),
                  amount: String(total),
                },
              ],
              ...(requested
                ? {
                    refundRequestedAmount: 50000,
                    refundRequestedAt: clampToNow(
                      shiftMinutes(completedAt, 60),
                    ),
                    refundReason:
                      'Khách hàng đề nghị điều chỉnh phí tư vấn da liễu theo chính sách ưu đãi tái khám.',
                  }
                : {}),
            },
          });

          if (scenario.billing && scenario.billing !== 'UNPAID') {
            const provider =
              scenario.billing === 'PAID_CASH' ? 'COUNTER' : 'SEPAY';
            await prisma.paymentTransaction.create({
              data: {
                invoiceId: invoice.id,
                provider,
                externalTransactionId: `TXN-2026-${String(scenario.number).padStart(4, '0')}${suffix}`,
                idempotencyKey: `txn:pay:${scenario.number}${suffix}`,
                transactionType: 'PAYMENT',
                amount: total,
                status: 'SUCCESS',
                occurredAt: paymentOccurredAt,
                createdAt: paymentOccurredAt,
                processedBy: provider === 'COUNTER' ? receptionist.id : null,
              },
            });

            if (refunded) {
              const refundAt = clampToNow(shiftMinutes(paymentOccurredAt, 45));
              await prisma.paymentTransaction.create({
                data: {
                  invoiceId: invoice.id,
                  provider: 'COUNTER',
                  externalTransactionId: `RFD-2026-${String(scenario.number).padStart(4, '0')}`,
                  idempotencyKey: `txn:refund:${scenario.number}`,
                  transactionType: 'REFUND',
                  amount: total,
                  status: 'SUCCESS',
                  processedBy: receptionist.id,
                  occurredAt: refundAt,
                  createdAt: refundAt,
                },
              });
            }
          }

          return invoice;
        };

        // --------------------------------------------------------------------
        // Create Appointments, CareSessions, Consultations, Invoices & Reviews
        // --------------------------------------------------------------------
        const createdCases = new Map<
          number,
          {
            appointmentId: string;
            careSessionId: string;
            consultationId: string | null;
          }
        >();
        const queueNumbers = new Map<string, number>();

        // 1) Resolve slots in operational stage order so earlier stages get earlier slots
        //    (e.g., WAITING_PAYMENT / WAITING_LAB / IN_CONSULTATION < WAITING / CHECKED_IN < SCHEDULED)
        const stagePriority = (scenario: DemoCase): number => {
          if (scenario.offset < 0) return 0;
          if (scenario.offset > 0) return 9;
          switch (scenario.status) {
            case 'COMPLETED':
              return 1;
            case 'WAITING_PAYMENT':
              return 2;
            case 'WAITING_LAB':
              return scenario.labs === 'WAITING' ? 3 : 4;
            case 'IN_CONSULTATION':
              return 4;
            case 'CALLED':
              return 5;
            case 'CHECKED_IN':
            case 'WAITING':
              return 6;
            case 'SCHEDULED':
              return 7;
            default:
              return 8;
          }
        };

        const resolvedCases: {
          scenario: DemoCase;
          effectiveOffset: number;
          effectiveHour: number;
          effectiveMinute: number;
          slot: {
            id: string;
            startsAt: Date;
            endsAt: Date;
            doctorScheduleId: string;
          };
        }[] = [];

        for (const scenario of [...DEMO_CASES].sort(
          (a, b) => stagePriority(a) - stagePriority(b) || a.number - b.number,
        )) {
          let effectiveOffset = scenario.offset;
          let effectiveHour = scenario.hour;
          let effectiveMinute = scenario.minute ?? 0;

          if (scenario.offset === 0) {
            let picked: { offset: number; hour: number; minute: number };
            if (scenario.status === 'NO_SHOW') {
              // NO_SHOW must always belong to an already-ended slot (never in the future)
              if (endedToday.length > 0) {
                picked = pickSlot(scenario.doctor, [endedToday[0]]);
              } else {
                picked = { offset: -1, hour: 16, minute: 30 };
                usedDoctorSlots.add(
                  `${scenario.doctor}:${picked.offset}:${picked.hour}:${picked.minute}`,
                );
              }
            } else if (scenario.status === 'WAITING_PAYMENT') {
              // WAITING_PAYMENT must always belong to an already-ended slot (never in the future)
              if (lastEnded) {
                picked = pickSlot(scenario.doctor, [lastEnded]);
              } else {
                // Early morning before 08:30: place on yesterday's final afternoon slot
                picked = {
                  offset: -1,
                  hour: 17,
                  minute: scenario.number === 38 ? 0 : 30,
                };
                usedDoctorSlots.add(
                  `${scenario.doctor}:${picked.offset}:${picked.hour}:${picked.minute}`,
                );
              }
            } else if (
              scenario.status === 'WAITING_LAB' &&
              scenario.labs === 'WAITING'
            ) {
              picked = pickSlot(
                scenario.doctor,
                recentEnded
                  ? [recentEnded, currentOrNext, ...upcomingSlots]
                  : [currentOrNext, ...upcomingSlots],
              );
            } else if (
              scenario.status === 'WAITING_LAB' ||
              scenario.status === 'IN_CONSULTATION' ||
              scenario.status === 'CALLED'
            ) {
              picked = pickSlot(scenario.doctor, [
                currentOrNext,
                ...upcomingSlots,
              ]);
            } else {
              // WAITING, CHECKED_IN (stage 6) are picked BEFORE SCHEDULED (stage 7)
              picked = pickSlot(scenario.doctor, upcomingSlots);
            }
            effectiveOffset = picked.offset;
            effectiveHour = picked.hour;
            effectiveMinute = picked.minute;
          } else {
            usedDoctorSlots.add(
              `${scenario.doctor}:${effectiveOffset}:${effectiveHour}:${effectiveMinute}`,
            );
          }

          resolvedCaseTimings.set(scenario.number, {
            offset: effectiveOffset,
            hour: effectiveHour,
            minute: effectiveMinute,
          });

          const slot = slotFor(
            scenario.doctor,
            effectiveOffset,
            effectiveHour,
            effectiveMinute,
          );
          resolvedCases.push({
            scenario,
            effectiveOffset,
            effectiveHour,
            effectiveMinute,
            slot,
          });
        }

        // 2) Sort chronologically by slot.startsAt so queueNumber (A-001, A-002...)
        //    always strictly follows appointment time order within each specialty & day
        resolvedCases.sort(
          (a, b) =>
            a.slot.startsAt.getTime() - b.slot.startsAt.getTime() ||
            a.scenario.number - b.scenario.number,
        );

        for (const {
          scenario,
          effectiveOffset,
          effectiveHour,
          effectiveMinute,
          slot,
        } of resolvedCases) {
          const doctor = doctors.find(
            (entry) => entry.doctorCode === scenario.doctor,
          )!;
          const patient = patients[scenario.patient];

          const isPast = effectiveOffset < 0;
          const isQueued = !['SCHEDULED', 'NO_SHOW', 'CANCELLED'].includes(
            scenario.status,
          );
          const bookedAt =
            scenario.source === 'WALK_IN'
              ? clampToNow(shiftMinutes(slot.startsAt, -12))
              : clampToNow(clinicDateTime(effectiveOffset - 2, 10, 15));
          const checkedInAt = clampToNow(shiftMinutes(slot.startsAt, -10));
          const calledAt = clampToNow(shiftMinutes(slot.startsAt, -2));
          const startedAt = clampToNow(slot.startsAt);
          const completedAt = clampToNow(shiftMinutes(slot.startsAt, 22));
          const cancelledAt = clampToNow(shiftMinutes(slot.startsAt, -360));

          const queueKey = `${doctor.specialtyId}:${effectiveOffset}`;
          const queueNumber = (queueNumbers.get(queueKey) ?? 0) + 1;
          if (isQueued) queueNumbers.set(queueKey, queueNumber);

          const appointment = await prisma.appointment.create({
            data: {
              appointmentCode: `MDC-2026-${String(scenario.number).padStart(4, '0')}`,
              patientId: patient.id,
              createdBy:
                scenario.source === 'WALK_IN' || !patient.userId
                  ? receptionist.id
                  : patient.userId,
              bookingSource: scenario.source ?? 'PATIENT',
              reason: scenario.reason,
              createdAt: bookedAt,
              status:
                scenario.status === 'CANCELLED'
                  ? 'CANCELLED'
                  : scenario.pendingResolution
                    ? 'PENDING_RESOLUTION'
                    : 'CONFIRMED',
              ...(scenario.status === 'CANCELLED'
                ? {
                    cancelledAt,
                    cancelledBy: patient.userId ?? receptionist.id,
                    cancellationReason:
                      scenario.cancellationReason ??
                      'Bệnh nhân chủ động hủy lịch hẹn.',
                  }
                : {}),
            },
          });

          const careSession = await prisma.careSession.create({
            data: {
              appointmentId: appointment.id,
              appointmentSlotId: slot.id,
              specialtyId: doctor.specialtyId,
              status: scenario.status,
              createdAt: bookedAt,
              ...(isQueued
                ? {
                    queueDate: clinicDateOnly(effectiveOffset),
                    queueNumber,
                    queuePosition: queueNumber,
                    checkedInAt,
                    checkedInBy: receptionist.id,
                    priorityType:
                      scenario.source === 'WALK_IN'
                        ? 'WALK_IN'
                        : scenario.labs && scenario.labs !== 'WAITING'
                          ? 'RETURNING_LAB'
                          : 'APPOINTMENT_ON_TIME',
                  }
                : {}),
              ...(![
                'SCHEDULED',
                'NO_SHOW',
                'CANCELLED',
                'CHECKED_IN',
                'WAITING',
              ].includes(scenario.status)
                ? { calledAt }
                : {}),
            },
          });
          const hasConsultation =
            [
              'IN_CONSULTATION',
              'WAITING_LAB',
              'WAITING_PAYMENT',
              'COMPLETED',
            ].includes(scenario.status) || Boolean(scenario.billing);

          let consultationId: string | null = null;
          if (hasConsultation) {
            const isLocked = [
              'WAITING_PAYMENT',
              'COMPLETED',
              'CANCELLED',
            ].includes(scenario.status);
            const labData: Record<string, unknown> = scenario.labs
              ? await makeLabs(scenario, startedAt)
              : { orders: [], results: [], resultFiles: [] };
            if (scenario.patientAdvice) {
              labData.patientAdvice = scenario.patientAdvice;
            }

            const diagnosisList = scenario.diagnosis
              ? [
                  {
                    diagnosisCode: scenario.diagnosis.code,
                    diagnosisName: scenario.diagnosis.name,
                    isPrimary: true,
                    createdAt: completedAt,
                  },
                  ...(scenario.diagnosis.secondary
                    ? [
                        {
                          diagnosisCode: scenario.diagnosis.secondary.code,
                          diagnosisName: scenario.diagnosis.secondary.name,
                          isPrimary: false,
                          createdAt: completedAt,
                        },
                      ]
                    : []),
                ]
              : [
                  {
                    diagnosisCode: 'Z00.0',
                    diagnosisName: 'Khám sức khỏe ngoại trú',
                    isPrimary: true,
                    createdAt: completedAt,
                  },
                ];

            const consultation = await prisma.consultation.create({
              data: {
                careSessionId: careSession.id,
                startedAt,
                completedAt: isLocked ? completedAt : null,
                lockedAt: isLocked ? completedAt : null,
                createdAt: startedAt,
                clinicalNotes:
                  scenario.clinicalNotes ??
                  `Đã thăm khám lâm sàng theo lý do: ${scenario.reason}.`,
                labOrderNotes: JSON.stringify(labData),
                followUpDate:
                  isLocked && scenario.status === 'COMPLETED'
                    ? clinicDateOnly(effectiveOffset + 14)
                    : null,
                prescription: (scenario.prescription ?? []).map((item) => ({
                  id: randomUUID(),
                  ...item,
                })),
                diagnoses: { create: diagnosisList },
              },
            });

            consultationId = consultation.id;

            if (scenario.billing) {
              await billConsultation(
                scenario,
                appointment.id,
                consultation.id,
                doctor,
                completedAt,
              );
            }

            if (scenario.review) {
              const reviewedAt = clampToNow(shiftMinutes(completedAt, 120));
              await prisma.review.create({
                data: {
                  consultationId: consultation.id,
                  doctorRating: scenario.review.doctorRating,
                  serviceRating: scenario.review.serviceRating,
                  criteriaRatings: {
                    doctor: scenario.review.doctorRating,
                    waiting: scenario.review.serviceRating,
                    facility: 5,
                    guidance: scenario.review.serviceRating,
                  },
                  comment: scenario.review.comment,
                  createdAt: reviewedAt,
                },
              });
            }
          }

          createdCases.set(scenario.number, {
            appointmentId: appointment.id,
            careSessionId: careSession.id,
            consultationId,
          });

          // Notifications
          const recipients = [
            ...new Set(
              [patient.userId, doctor.userId].filter((id): id is string =>
                Boolean(id),
              ),
            ),
          ];
          if (recipients.length > 0) {
            await prisma.notification.createMany({
              data: recipients.map((userId) => ({
                userId,
                notificationType:
                  scenario.status === 'CANCELLED'
                    ? 'APPOINTMENT_CANCEL'
                    : 'APPOINTMENT_CREATE',
                title:
                  scenario.status === 'CANCELLED'
                    ? `Đã hủy lịch hẹn ${appointment.appointmentCode}`
                    : `Lịch hẹn ${appointment.appointmentCode} — ${doctor.room.name}`,
                content: `${patient.fullName} • ${scenario.reason} (${clinicDateStr(effectiveOffset)} ${String(effectiveHour).padStart(2, '0')}:${String(effectiveMinute).padStart(2, '0')}).`,
                referenceType: 'APPOINTMENT',
                referenceId: appointment.id,
                createdAt: bookedAt,
                readAt: isPast ? completedAt : null,
              })),
            });
          }

          // Operational Audit Logs
          const auditTime =
            scenario.status === 'COMPLETED'
              ? completedAt
              : scenario.status === 'CANCELLED'
                ? cancelledAt
                : isQueued
                  ? checkedInAt
                  : bookedAt;
          const actionCode =
            scenario.status === 'COMPLETED'
              ? 'CONSULTATION_COMPLETE'
              : scenario.status === 'CANCELLED'
                ? 'APPOINTMENT_CANCEL'
                : isQueued
                  ? 'APPOINTMENT_CHECK_IN'
                  : 'APPOINTMENT_CREATE';
          await prisma.auditLog.create({
            data: {
              actorType: 'USER',
              actorUserId:
                actionCode === 'CONSULTATION_COMPLETE'
                  ? doctor.userId
                  : actionCode === 'APPOINTMENT_CHECK_IN'
                    ? receptionist.id
                    : (patient.userId ?? receptionist.id),
              actorDisplayName:
                actionCode === 'CONSULTATION_COMPLETE'
                  ? doctor.user.fullName
                  : actionCode === 'APPOINTMENT_CHECK_IN'
                    ? receptionist.fullName
                    : patient.fullName,
              actorRole:
                actionCode === 'CONSULTATION_COMPLETE'
                  ? 'DOCTOR'
                  : actionCode === 'APPOINTMENT_CHECK_IN'
                    ? 'RECEPTIONIST'
                    : 'PATIENT',
              actionCode,
              module:
                actionCode === 'CONSULTATION_COMPLETE'
                  ? 'CONSULTATIONS'
                  : 'APPOINTMENTS',
              targetType: 'APPOINTMENT',
              targetId: appointment.id,
              result: 'SUCCESS',
              occurredAt: auditTime,
              idempotencyKey: `audit:case:${scenario.number}`,
              afterSnapshot: {
                appointmentCode: appointment.appointmentCode,
                status: scenario.status,
                specialty: doctor.room.name,
              },
              source: 'WEB_APP',
            },
          });
        }
        console.log(
          `4/6 Đã tạo ${DEMO_CASES.length} ca vận hành (lịch sử 14 ngày, hàng chờ hôm nay và lịch sắp tới).`,
        );

        // --------------------------------------------------------------------
        // Internal Referrals (1 completed yesterday, 1 active today, 1 pending)
        // --------------------------------------------------------------------
        const entDoctor = doctors.find((d) => d.doctorCode === 'BS-009')!;
        const pedDoctor = doctors.find((d) => d.doctorCode === 'BS-005')!;

        // Completed referral from case 24 (yesterday)
        {
          const source = createdCases.get(24)!;
          const slot = slotFor('BS-009', -1, 11);
          const referral = await prisma.internalReferral.create({
            data: {
              sourceConsultationId: source.consultationId!,
              targetSpecialtyId: entDoctor.specialtyId,
              requestedDoctorId: entDoctor.id,
              reason:
                'Hội chẩn chuyên sâu Tai Mũi Họng đánh giá triệu chứng ù tai.',
              priority: 'NORMAL',
              status: 'COMPLETED',
              createdAt: clinicDateTime(-1, 10, 20),
            },
          });
          const key = `${entDoctor.specialtyId}:-1`;
          const queueNumber = (queueNumbers.get(key) ?? 0) + 1;
          queueNumbers.set(key, queueNumber);
          const careSession = await prisma.careSession.create({
            data: {
              appointmentId: source.appointmentId,
              appointmentSlotId: slot.id,
              specialtyId: entDoctor.specialtyId,
              incomingReferralId: referral.id,
              status: 'COMPLETED',
              queueDate: clinicDateOnly(-1),
              queueNumber,
              queuePosition: queueNumber,
              priorityType: 'REFERRAL',
              checkedInAt: shiftMinutes(slot.startsAt, -5),
              checkedInBy: receptionist.id,
              calledAt: slot.startsAt,
              createdAt: clinicDateTime(-1, 10, 25),
            },
          });
          const consultation = await prisma.consultation.create({
            data: {
              careSessionId: careSession.id,
              startedAt: slot.startsAt,
              completedAt: shiftMinutes(slot.startsAt, 20),
              lockedAt: shiftMinutes(slot.startsAt, 20),
              createdAt: slot.startsAt,
              clinicalNotes:
                'Nội soi vòi nhĩ thông thoáng, chưa ghi nhận tổn thương thực thể. Duy trì điều trị nội khoa và theo dõi.',
              prescription: [],
              diagnoses: {
                create: {
                  diagnosisCode: 'H93.1',
                  diagnosisName: 'Ù tai chức năng (hội chẩn chuyên khoa)',
                  isPrimary: true,
                  createdAt: shiftMinutes(slot.startsAt, 20),
                },
              },
            },
          });
          await billConsultation(
            DEMO_CASES.find((c) => c.number === 24)!,
            source.appointmentId,
            consultation.id,
            entDoctor,
            shiftMinutes(slot.startsAt, 20),
            'R',
          );
        }

        // Scheduled/active referral today from case 40 (Mắt -> Tai Mũi Họng)
        {
          const source = createdCases.get(40)!;
          const sourceCase = resolvedCases.find(
            (r) => r.scenario.number === 40,
          )!;
          const pickedRefSlot = pickSlot('BS-009', upcomingSlots);
          const slot = slotFor(
            'BS-009',
            pickedRefSlot.offset,
            pickedRefSlot.hour,
            pickedRefSlot.minute,
          );
          const refTime = clampToNow(
            shiftMinutes(sourceCase.slot.startsAt, 10),
          );
          const referral = await prisma.internalReferral.create({
            data: {
              sourceConsultationId: source.consultationId!,
              targetSpecialtyId: entDoctor.specialtyId,
              requestedDoctorId: entDoctor.id,
              reason:
                'Hội chẩn Tai Mũi Họng kiểm tra đau hốc mắt nghi do viêm xoang.',
              priority: 'URGENT',
              status: 'SCHEDULED',
              createdAt: refTime,
            },
          });
          const key = `${entDoctor.specialtyId}:${pickedRefSlot.offset}`;
          const queueNumber = (queueNumbers.get(key) ?? 0) + 1;
          queueNumbers.set(key, queueNumber);
          await prisma.careSession.create({
            data: {
              appointmentId: source.appointmentId,
              appointmentSlotId: slot.id,
              specialtyId: entDoctor.specialtyId,
              incomingReferralId: referral.id,
              status: 'WAITING',
              queueDate: clinicDateOnly(pickedRefSlot.offset),
              queueNumber,
              queuePosition: queueNumber,
              priorityType: 'REFERRAL',
              checkedInAt: refTime,
              checkedInBy: receptionist.id,
              createdAt: refTime,
            },
          });
        }

        // Pending referral today from case 34 waiting receptionist to schedule
        {
          const source = createdCases.get(34)!;
          const sourceCase = resolvedCases.find(
            (r) => r.scenario.number === 34,
          )!;
          await prisma.internalReferral.create({
            data: {
              sourceConsultationId: source.consultationId!,
              targetSpecialtyId: pedDoctor.specialtyId,
              requestedDoctorId: pedDoctor.id,
              reason:
                'Chuyển chuyên khoa đánh giá thêm triệu chứng hô hấp đi kèm.',
              priority: 'NORMAL',
              status: 'PENDING',
              createdAt: clampToNow(shiftMinutes(sourceCase.slot.startsAt, 12)),
            },
          });
        }

        // --------------------------------------------------------------------
        // Leave Requests, Schedule Exceptions & Doctor Replacement Proposals
        // --------------------------------------------------------------------
        const fromDoctor = doctors.find((d) => d.doctorCode === 'BS-003')!;
        const toDoctor = doctors.find((d) => d.doctorCode === 'BS-004')!;

        const exceptionConfigs = [
          {
            caseNumber: 46,
            offset: 3,
            exceptionStatus: 'PENDING_REASSIGNMENT' as const,
            resolution: null,
            reassignmentStatus: null,
            leaveStatus: 'RESOLVING' as const,
            reason:
              'Bác sĩ Lê Quốc Bình có lịch hội thảo chuyên môn buổi sáng.',
          },
          {
            caseNumber: 47,
            offset: 4,
            exceptionStatus: 'PROPOSED' as const,
            resolution: 'REASSIGNED' as const,
            reassignmentStatus: 'PROPOSED' as const,
            leaveStatus: 'RESOLVING' as const,
            reason:
              'Bác sĩ Lê Quốc Bình có việc gia đình buổi sáng, cần bố trí bác sĩ cùng chuyên khoa hỗ trợ.',
          },
          {
            caseNumber: 48,
            offset: 6,
            exceptionStatus: 'RESOLVED' as const,
            resolution: 'REASSIGNED' as const,
            reassignmentStatus: 'CONFIRMED' as const,
            leaveStatus: 'APPROVED' as const,
            reason:
              'Bác sĩ Lê Quốc Bình tham dự hội nghị chuyên môn ngoại khoa buổi sáng.',
          },
        ];

        for (const cfg of exceptionConfigs) {
          const source = createdCases.get(cfg.caseNumber)!;
          const scenario = DEMO_CASES.find((c) => c.number === cfg.caseNumber)!;
          const fromSlot = slotFor('BS-003', cfg.offset, 9);
          const toSlot = slotFor('BS-004', cfg.offset, 9);
          const isTerminal = cfg.leaveStatus === 'APPROVED';

          const leave = await prisma.leaveRequest.create({
            data: {
              doctorId: fromDoctor.id,
              staffUserId: fromDoctor.userId,
              requestType: 'PLANNED_LEAVE',
              source: 'DOCTOR_REQUEST',
              priority: 'NORMAL',
              startsAt: clinicDateTime(cfg.offset, 8),
              endsAt: clinicDateTime(cfg.offset, 12),
              reason: cfg.reason,
              status: cfg.leaveStatus,
              reviewedBy: admin.id,
              reviewedAt: clampToNow(clinicDateTime(-1, 16, 0)),
              createdAt: clinicDateTime(-2, 11, 0),
            },
          });

          const exception = await prisma.scheduleException.create({
            data: {
              leaveRequestId: leave.id,
              careSessionId: source.careSessionId,
              originalDoctorId: fromDoctor.id,
              status: cfg.exceptionStatus,
              resolution: cfg.resolution,
              reason: cfg.reason,
              createdAt: clinicDateTime(-1, 16, 5),
              ...(isTerminal
                ? {
                    resolvedBy: admin.id,
                    resolvedAt: clampToNow(clinicDateTime(-1, 17, 0)),
                  }
                : {}),
            },
          });

          if (cfg.reassignmentStatus) {
            await prisma.scheduleReassignment.create({
              data: {
                exceptionId: exception.id,
                fromDoctorId: fromDoctor.id,
                toDoctorId: toDoctor.id,
                fromSlotId: fromSlot.id,
                toSlotId: toSlot.id,
                proposedBy: admin.id,
                status: cfg.reassignmentStatus,
                createdAt: clinicDateTime(-1, 16, 10),
                ...(isTerminal
                  ? {
                      confirmedBy: patients[scenario.patient].userId,
                      confirmedAt: clampToNow(clinicDateTime(-1, 17, 0)),
                    }
                  : {}),
              },
            });
          }

          const sourceSchedule = schedules.find(
            (s) => s.id === fromSlot.doctorScheduleId,
          )!;
          await prisma.appointmentSlot.updateMany({
            where: { doctorScheduleId: sourceSchedule.id },
            data: {
              isBlocked: true,
              blockReason: 'Bác sĩ nghỉ phép buổi sáng.',
            },
          });
          await prisma.doctorSchedule.update({
            where: { id: sourceSchedule.id },
            data: { status: 'ABSENT' },
          });

          const weekday = new Intl.DateTimeFormat('en-US', {
            weekday: 'short',
            timeZone: 'Asia/Ho_Chi_Minh',
          }).format(clinicDateTime(cfg.offset, 8));
          const dayOfWeek =
            ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(weekday) +
            1;
          const workSchedule = staffSchedules.find(
            (s) =>
              s.staffUserId === fromDoctor.userId &&
              s.dayOfWeek === dayOfWeek &&
              new Date(s.startsAt).getUTCHours() === 1,
          )!;
          await prisma.leaveRequestSchedule.create({
            data: {
              leaveRequestId: leave.id,
              staffWorkScheduleId: workSchedule.id!,
            },
          });
        }

        // Leave Requests: 1 past APPROVED, 1 future PENDING (doctor), 1 today URGENT (receptionist)
        await prisma.leaveRequest.create({
          data: {
            doctorId: doctors[1].id,
            staffUserId: doctors[1].userId,
            requestType: 'PLANNED_LEAVE',
            source: 'DOCTOR_REQUEST',
            priority: 'NORMAL',
            startsAt: clinicDateTime(-6, 13),
            endsAt: clinicDateTime(-6, 18),
            reason: 'Tham gia tập huấn cập nhật phác đồ điều trị nội khoa.',
            status: 'APPROVED',
            reviewedBy: admin.id,
            reviewedAt: clinicDateTime(-8, 15, 0),
            createdAt: clinicDateTime(-9, 10, 0),
          },
        });
        await prisma.doctorSchedule.updateMany({
          where: {
            doctorId: doctors[1].id,
            startsAt: { gte: clinicDateTime(-6, 13) },
            endsAt: { lte: clinicDateTime(-6, 18) },
          },
          data: { status: 'ABSENT' },
        });

        await prisma.leaveRequest.create({
          data: {
            doctorId: doctors[1].id,
            staffUserId: doctors[1].userId,
            requestType: 'PLANNED_LEAVE',
            source: 'DOCTOR_REQUEST',
            priority: 'NORMAL',
            startsAt: clinicDateTime(5, 13),
            endsAt: clinicDateTime(5, 18),
            reason: 'Xin nghỉ phép buổi chiều giải quyết việc gia đình.',
            status: 'PENDING',
            createdAt: clampToNow(clinicDateTime(0, 8, 15)),
          },
        });

        const urgentLeave = await prisma.leaveRequest.create({
          data: {
            staffUserId: receptionists[1].id,
            requestType: 'URGENT_ABSENCE',
            priority: 'URGENT',
            source: 'DOCTOR_REQUEST',
            startsAt: clinicDateTime(0, 13),
            endsAt: clinicDateTime(0, 18),
            reason: 'Xin nghỉ đột xuất ca chiều do việc gia đình khẩn cấp.',
            status: 'PENDING',
            createdAt: clampToNow(clinicDateTime(0, 8, 30)),
          },
        });

        await prisma.notification.create({
          data: {
            userId: admin.id,
            notificationType: 'LEAVE_REQUEST_CREATE',
            title: 'Thông báo đơn xin nghỉ đột xuất',
            content: `${receptionists[1].fullName}: ${urgentLeave.reason}`,
            referenceType: 'LEAVE_REQUEST',
            referenceId: urgentLeave.id,
            createdAt: clampToNow(clinicDateTime(0, 8, 30)),
          },
        });

        // AI Conversation Log linked to case 44
        const aiCase = createdCases.get(44)!;
        const aiTime = clampToNow(clinicDateTime(0, 8, 45));
        await prisma.aiConversationLog.create({
          data: {
            patientId: patients[5].id,
            startedAt: shiftMinutes(aiTime, -3),
            endedAt: aiTime,
            createdAt: aiTime,
            messages: [
              {
                role: 'user',
                content:
                  'Mình bị ho kéo dài sau cảm lạnh, muốn đặt lịch khám hô hấp vào 2 ngày tới lúc 10 giờ sáng.',
              },
              {
                role: 'assistant',
                content:
                  'Đã đặt thành công lịch hẹn với TS.BS Võ Ngọc Mai (Phòng P103) lúc 10:00. Bạn có thể kiểm tra chi tiết trong mục Lịch hẹn của tôi.',
                appointmentId: aiCase.appointmentId,
              },
            ],
          },
        });
        console.log(
          '5/6 Đã tạo chuyển chuyên khoa, nghỉ phép, ngoại lệ đổi bác sĩ, thông báo và nhật ký AI.',
        );

        // --------------------------------------------------------------------
        // Integrity Assertions
        // --------------------------------------------------------------------
        const sessions = await prisma.careSession.findMany({
          include: {
            appointment: true,
            appointmentSlot: { include: { doctorSchedule: true } },
            consultation: { include: { diagnoses: true } },
            incomingReferral: true,
          },
        });
        assert.equal(await prisma.role.count(), Object.values(RoleEnum).length);
        assert.equal(
          await prisma.permission.count(),
          Object.values(PermissionEnum).length,
        );
        assert.equal(await prisma.specialty.count(), 11);
        assert.equal(await prisma.doctor.count(), 19);
        assert.equal(await prisma.appointment.count(), DEMO_CASES.length);
        assert.equal(sessions.length, DEMO_CASES.length + 2);

        // Enforce max 1 appointment per patient per day
        const patientDaySet = new Set<string>();
        for (const appt of await prisma.appointment.findMany({
          include: {
            careSessions: {
              where: { incomingReferralId: null },
              include: { appointmentSlot: true },
            },
          },
        })) {
          const primarySlot = appt.careSessions[0]?.appointmentSlot;
          assert.ok(
            primarySlot,
            `Missing primary slot for ${appt.appointmentCode}`,
          );
          const dayKey = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(primarySlot.startsAt);
          const uniqueKey = `${appt.patientId}:${dayKey}`;
          assert.ok(
            !patientDaySet.has(uniqueKey),
            `Patient ${appt.patientId} has multiple appointments on ${dayKey}`,
          );
          patientDaySet.add(uniqueKey);
        }

        // Enforce chronological queue numbers per (specialtyId, queueDate)
        const queuedBySpecialtyDay = new Map<string, typeof sessions>();
        for (const session of sessions) {
          if (session.queueDate && session.queueNumber !== null) {
            const key = `${session.specialtyId}:${session.queueDate.toISOString()}`;
            const list = queuedBySpecialtyDay.get(key) ?? [];
            list.push(session);
            queuedBySpecialtyDay.set(key, list);
          }
        }
        for (const [key, list] of queuedBySpecialtyDay) {
          const sorted = [...list].sort(
            (a, b) => (a.queueNumber ?? 0) - (b.queueNumber ?? 0),
          );
          for (let i = 1; i < sorted.length; i++) {
            assert.ok(
              sorted[i].appointmentSlot.startsAt.getTime() >=
                sorted[i - 1].appointmentSlot.startsAt.getTime(),
              `Queue order inversion in ${key}: STT ${sorted[i - 1].queueNumber} (${sorted[i - 1].appointmentSlot.startsAt.toISOString()}) > STT ${sorted[i].queueNumber} (${sorted[i].appointmentSlot.startsAt.toISOString()})`,
            );
          }
        }

        // Enforce no SCHEDULED session starts before an already WAITING/CHECKED_IN session for the same doctor on the same day
        for (const session of sessions) {
          if (session.status !== 'SCHEDULED') continue;
          const docId = session.appointmentSlot.doctorSchedule.doctorId;
          const sessionDate = formatVietnamDate(
            session.appointmentSlot.startsAt,
          );
          const sameDayQueued = sessions.filter(
            (other) =>
              other.appointmentSlot.doctorSchedule.doctorId === docId &&
              ['CHECKED_IN', 'WAITING', 'CALLED'].includes(other.status) &&
              formatVietnamDate(other.appointmentSlot.startsAt) === sessionDate,
          );
          for (const queued of sameDayQueued) {
            assert.ok(
              session.appointmentSlot.startsAt.getTime() >
                queued.appointmentSlot.startsAt.getTime(),
              `SCHEDULED session ${session.id} starts before WAITING session ${queued.id} for doctor ${docId}`,
            );
          }
        }

        // Strict time-consistency checks relative to SEED_NOW
        const oneHourAgo = shiftMinutes(SEED_NOW, -60);
        for (const session of sessions) {
          if (
            session.appointmentSlot.endsAt <= oneHourAgo &&
            session.status !== 'WAITING_PAYMENT'
          ) {
            assert.ok(
              ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'INCOMPLETE'].includes(
                session.status,
              ),
              `Past session ${session.id} (${session.appointmentSlot.startsAt.toISOString()}) must be finalized, got ${session.status}`,
            );
          }
          if (session.status === 'WAITING_PAYMENT') {
            assert.ok(
              session.appointmentSlot.endsAt <= SEED_NOW,
              `WAITING_PAYMENT session ${session.id} must have already ended before SEED_NOW`,
            );
          }
          if (session.status === 'SCHEDULED') {
            assert.ok(
              session.appointmentSlot.startsAt > SEED_NOW,
              `SCHEDULED session ${session.id} must be in the future relative to SEED_NOW`,
            );
          }
          if (['CHECKED_IN', 'WAITING', 'CALLED'].includes(session.status)) {
            assert.ok(
              session.appointmentSlot.endsAt > SEED_NOW,
              `Queue session ${session.id} (${session.status}) must not have an expired slot`,
            );
          }
          if (['WAITING_PAYMENT', 'COMPLETED'].includes(session.status)) {
            assert.ok(
              session.consultation?.lockedAt &&
                session.consultation.completedAt,
              `Unfinished clinical record ${session.id}`,
            );
            assert.ok(
              session.consultation.diagnoses.some((d) => d.isPrimary),
              `Missing primary diagnosis for ${session.id}`,
            );
          }
        }

        // No double-booked active slots
        const activeSlotIds = sessions
          .filter(
            (s) => !['CANCELLED', 'NO_SHOW', 'INCOMPLETE'].includes(s.status),
          )
          .map((s) => s.appointmentSlotId);
        assert.equal(
          new Set(activeSlotIds).size,
          activeSlotIds.length,
          'Double-booked slot detected in demo data',
        );

        // CLS rooms must have 0 bookable consultation slots
        for (const room of DIAGNOSTIC_ROOMS) {
          const doctor = doctors.find((d) => d.room.code === room.code)!;
          assert.equal(
            await prisma.appointmentSlot.count({
              where: { doctorSchedule: { doctorId: doctor.id } },
            }),
            0,
            'CLS must not have bookable consultation slots',
          );
        }

        // Invoice code format & balance checks
        for (const invoice of await prisma.invoice.findMany({
          include: {
            transactions: true,
            consultation: { include: { careSession: true } },
          },
        })) {
          assert.match(invoice.invoiceCode, /^MDC[A-F0-9]{24}$/);
          const net = invoice.transactions
            .filter((p) => p.status === 'SUCCESS')
            .reduce(
              (sum, p) =>
                sum +
                Number(p.amount) * (p.transactionType === 'REFUND' ? -1 : 1),
              0,
            );
          if (invoice.consultation?.careSession.status === 'WAITING_PAYMENT') {
            assert.ok(net < Number(invoice.totalAmount));
          }
          if (
            invoice.consultation?.careSession.status === 'COMPLETED' &&
            !invoice.refundRequestedAt &&
            !invoice.transactions.some((p) => p.transactionType === 'REFUND')
          ) {
            assert.ok(net >= Number(invoice.totalAmount));
          }
        }

        assert.equal(await prisma.authSession.count(), 0);
        console.log(
          '6/6 Toàn bộ kiểm tra tính toàn vẹn dữ liệu, lịch sử, đơn thuốc và số dư thanh toán đã đạt.',
        );

        // --------------------------------------------------------------------
        // Demo Cheat-Sheet Output
        // --------------------------------------------------------------------
        console.log('\n=== TÀI KHOẢN DEMO (Mật khẩu chung: 123456) ===');
        console.table([
          ...admins.map((u) => ({
            role: 'ADMIN',
            name: u.fullName,
            email: u.email,
          })),
          ...receptionists.map((u) => ({
            role: 'RECEPTIONIST',
            name: u.fullName,
            email: u.email,
          })),
          ...doctors.slice(0, 4).map((d) => ({
            role: `DOCTOR (${d.doctorCode} - ${d.room.name})`,
            name: d.user.fullName,
            email: d.user.email,
          })),
          ...doctors.slice(16).map((d) => ({
            role: `CLS (${d.doctorCode} - ${d.room.roomCode})`,
            name: d.user.fullName,
            email: d.user.email,
          })),
          ...patients.slice(0, 4).map((p) => ({
            role: `PATIENT (${p.patientCode})`,
            name: p.fullName,
            email: p.email,
          })),
        ]);

        console.log(
          `\n=== CÁC CA TRỌNG TÂM CHO BUỔI DEMO (Ngày ${clinicDateStr(0)}) ===`,
        );
        console.table(
          DEMO_CASES.filter(
            (c) => c.offset >= 0 || c.number === 23 || c.number === 26,
          ).map((c) => {
            const resolved = resolvedCaseTimings.get(c.number) ?? {
              offset: c.offset,
              hour: c.hour,
              minute: c.minute ?? 0,
            };
            return {
              code: `MDC-2026-${String(c.number).padStart(4, '0')}`,
              date: clinicDateStr(resolved.offset),
              time: `${String(resolved.hour).padStart(2, '0')}:${String(resolved.minute).padStart(2, '0')}`,
              doctor: c.doctor,
              patient: patients[c.patient].patientCode,
              status: c.status,
              scenario: c.demoTag,
            };
          }),
        );
      },
      { timeout: 300000, maxWait: 30000 },
    );
  } catch (error) {
    for (const file of storedFiles) {
      await fileStore.remove(file.id, file.mimeType).catch(() => undefined);
    }
    throw error;
  } finally {
    await client.$disconnect();
  }
}

seedDemo().catch((error: unknown) => {
  console.error('Seed demo failed:', error);
  process.exitCode = 1;
});
