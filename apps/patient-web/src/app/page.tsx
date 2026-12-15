import DoctorsSection from "@/features/home/components/DoctorsSection";
import HeroBanner from "@/features/home/components/HeroBanner";
import HomeSwitch from "@/features/home/components/HomeSwitch";
import SpecialtiesSection from "@/features/home/components/SpecialtiesSection";
import AppDownloadSection from "@/features/home/components/AppDownloadSection";

export default function HomePage() {
  return (
    <HomeSwitch
      guest={
        <>
          <HeroBanner />
          <SpecialtiesSection />
          <DoctorsSection />
          <AppDownloadSection />
        </>
      }
    />
  );
}