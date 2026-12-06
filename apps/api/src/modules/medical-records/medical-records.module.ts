import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { DiagnosticResultFilesService } from '../diagnostic-results/diagnostic-result-files.service';
import { MedicalRecordsService } from './medical-records.service';
import { PatientMedicalRecordsController } from './patient-medical-records.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [PatientMedicalRecordsController],
  providers: [MedicalRecordsService, DiagnosticResultFilesService],
})
export class MedicalRecordsModule { }
