export const DIAGNOSTIC_ROOMS = [
  {
    code: 'CLS-LAB',
    name: 'Xét nghiệm',
    roomCode: 'P201',
    description:
      'Tiếp nhận mẫu máu, nước tiểu, phân và bệnh phẩm; thực hiện xét nghiệm, kiểm tra và trả kết quả.',
  },
  {
    code: 'CLS-US',
    name: 'Siêu âm',
    roomCode: 'P202',
    description:
      'Thực hiện siêu âm bụng, phụ khoa, thai và mô mềm; ghi nhận hình ảnh và trả kết luận siêu âm.',
  },
  {
    code: 'CLS-XRAY',
    name: 'X-quang',
    roomCode: 'P203',
    description:
      'Thực hiện chụp X-quang theo chỉ định; đối chiếu phim và trả kết luận chẩn đoán hình ảnh.',
  },
] as const;

export const DIAGNOSTIC_SERVICES = [
  {
    code: 'LAB-CBC',
    name: 'Tổng phân tích tế bào máu ngoại vi',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-LIVER',
    name: 'Xét nghiệm chức năng gan (AST, ALT, GGT)',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-GLUCOSE',
    name: 'Định lượng glucose máu',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-HBA1C',
    name: 'Định lượng HbA1c',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-LIPIDS',
    name: 'Xét nghiệm mỡ máu',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-RENAL',
    name: 'Xét nghiệm chức năng thận',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-URINE',
    name: 'Tổng phân tích nước tiểu',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-URIC',
    name: 'Định lượng acid uric',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'LAB-FUNGUS',
    name: 'Soi tươi tìm nấm',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'US-ABDOMEN',
    name: 'Siêu âm ổ bụng tổng quát',
    category: 'IMAGING',
    roomCode: 'CLS-US',
  },
  {
    code: 'US-GYN',
    name: 'Siêu âm phụ khoa',
    category: 'IMAGING',
    roomCode: 'CLS-US',
  },
  {
    code: 'US-PREGNANCY',
    name: 'Siêu âm thai',
    category: 'IMAGING',
    roomCode: 'CLS-US',
  },
  {
    code: 'US-SOFT-TISSUE',
    name: 'Siêu âm mô mềm',
    category: 'IMAGING',
    roomCode: 'CLS-US',
  },
  {
    code: 'CDHA-03',
    name: 'Siêu âm tim Doppler màu',
    category: 'IMAGING',
    roomCode: 'CLS-US',
  },
  {
    code: 'XRAY-CHEST',
    name: 'X-quang ngực',
    category: 'IMAGING',
    roomCode: 'CLS-XRAY',
  },
  {
    code: 'XRAY-JOINT',
    name: 'X-quang xương khớp',
    category: 'IMAGING',
    roomCode: 'CLS-XRAY',
  },
  {
    code: 'XN-SH-09',
    name: 'Troponin T định lượng (hs-cTnT)',
    category: 'LAB',
    roomCode: 'CLS-LAB',
  },
  {
    code: 'TDCN-01',
    name: 'Điện tâm đồ thường (ECG 12 chuyển đạo)',
    category: 'FUNCTION',
    roomCode: null,
  },
] as const;

export function findDiagnosticService(codeOrName: string) {
  return DIAGNOSTIC_SERVICES.find(
    (service) => service.code === codeOrName || service.name === codeOrName,
  );
}
