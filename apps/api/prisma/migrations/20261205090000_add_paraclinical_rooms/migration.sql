CREATE TYPE "SpecialtyType" AS ENUM ('CLINICAL', 'PARACLINICAL');
ALTER TABLE "specialties" ADD COLUMN "type" "SpecialtyType" NOT NULL DEFAULT 'CLINICAL';

INSERT INTO "specialties" (id, code, name, room_code, description, type, updated_at)
VALUES
  (gen_random_uuid(), 'CLS-LAB', 'Xét nghiệm', 'P201', 'Tiếp nhận mẫu, thực hiện xét nghiệm và trả kết quả xét nghiệm.', 'PARACLINICAL', now()),
  (gen_random_uuid(), 'CLS-US', 'Siêu âm', 'P202', 'Thực hiện và trả kết luận siêu âm.', 'PARACLINICAL', now()),
  (gen_random_uuid(), 'CLS-XRAY', 'X-quang', 'P203', 'Thực hiện chụp và trả kết luận X-quang.', 'PARACLINICAL', now())
ON CONFLICT (code) DO NOTHING;

-- Preserve legacy notes and references while routing known orders to their performing room.
DO $$
DECLARE
  consultation_row record;
  data jsonb;
  item jsonb;
  next_orders jsonb;
  service_code text;
  target_room_code text;
  target_id uuid;
BEGIN
  FOR consultation_row IN SELECT id, lab_order_notes FROM consultations WHERE lab_order_notes IS NOT NULL LOOP
    BEGIN
      data := consultation_row.lab_order_notes::jsonb;
    EXCEPTION WHEN invalid_text_representation THEN
      CONTINUE;
    END;
    IF jsonb_typeof(data) IS DISTINCT FROM 'object' OR jsonb_typeof(data->'orders') IS DISTINCT FROM 'array' THEN CONTINUE; END IF;
    next_orders := '[]'::jsonb;
    FOR item IN SELECT value FROM jsonb_array_elements(data->'orders') LOOP
      IF jsonb_typeof(item) IS DISTINCT FROM 'object' THEN
        next_orders := next_orders || jsonb_build_array(item);
        CONTINUE;
      END IF;
      service_code := COALESCE(item->>'serviceCode', CASE item->>'service'
        WHEN 'Tổng phân tích tế bào máu ngoại vi' THEN 'LAB-CBC'
        WHEN 'Xét nghiệm chức năng gan (AST, ALT, GGT)' THEN 'LAB-LIVER'
        WHEN 'Định lượng glucose máu' THEN 'LAB-GLUCOSE'
        WHEN 'Định lượng HbA1c' THEN 'LAB-HBA1C'
        WHEN 'Xét nghiệm mỡ máu' THEN 'LAB-LIPIDS'
        WHEN 'Xét nghiệm chức năng thận' THEN 'LAB-RENAL'
        WHEN 'Tổng phân tích nước tiểu' THEN 'LAB-URINE'
        WHEN 'Định lượng acid uric' THEN 'LAB-URIC'
        WHEN 'Soi tươi tìm nấm' THEN 'LAB-FUNGUS'
        WHEN 'Siêu âm ổ bụng tổng quát' THEN 'US-ABDOMEN'
        WHEN 'Siêu âm phụ khoa' THEN 'US-GYN'
        WHEN 'Siêu âm thai' THEN 'US-PREGNANCY'
        WHEN 'Siêu âm mô mềm' THEN 'US-SOFT-TISSUE'
        WHEN 'Siêu âm tim Doppler màu' THEN 'CDHA-03'
        WHEN 'X-quang ngực' THEN 'XRAY-CHEST'
        WHEN 'X-quang xương khớp' THEN 'XRAY-JOINT'
        WHEN 'Troponin T định lượng (hs-cTnT)' THEN 'XN-SH-09'
        WHEN 'Điện tâm đồ thường (ECG 12 chuyển đạo)' THEN 'TDCN-01'
      END);
      target_room_code := CASE
        WHEN service_code LIKE 'LAB-%' OR service_code = 'XN-SH-09' THEN 'CLS-LAB'
        WHEN service_code LIKE 'US-%' OR service_code = 'CDHA-03' THEN 'CLS-US'
        WHEN service_code LIKE 'XRAY-%' THEN 'CLS-XRAY'
      END;
      SELECT id INTO target_id FROM specialties WHERE code = target_room_code AND type = 'PARACLINICAL';
      IF target_room_code IS NULL AND service_code = 'TDCN-01' THEN
        SELECT cs.specialty_id INTO target_id FROM care_sessions cs WHERE cs.id = (SELECT care_session_id FROM consultations WHERE id = consultation_row.id);
      END IF;
      IF service_code IS NOT NULL AND target_id IS NOT NULL THEN
        item := item || jsonb_build_object(
          'serviceCode', service_code, 'performingSpecialtyId', target_id,
          'performingRoom', (SELECT room_code FROM specialties WHERE id = target_id),
          'performingRoomName', (SELECT name FROM specialties WHERE id = target_id),
          'category', CASE WHEN target_room_code = 'CLS-LAB' THEN 'LAB' WHEN service_code = 'TDCN-01' THEN 'FUNCTION' ELSE 'IMAGING' END
        );
      END IF;
      item := item || jsonb_build_object(
        'orderRef', COALESCE(NULLIF(item->>'orderRef', ''), item->>'service', gen_random_uuid()::text),
        'status', CASE WHEN item->>'status' = 'PENDING' THEN 'WAITING' ELSE COALESCE(item->>'status', 'WAITING') END,
        'purpose', COALESCE(item->>'purpose', data->>'reason', 'Theo chỉ định của bác sĩ khám'),
        'instructions', COALESCE(item->>'instructions', item->>'notes', data->>'notes', '')
      );
      next_orders := next_orders || jsonb_build_array(item);
    END LOOP;
    UPDATE consultations SET lab_order_notes = (data || jsonb_build_object('orders', next_orders))::text, updated_at = now() WHERE id = consultation_row.id;
  END LOOP;
END $$;
