import { Ambulance, PhoneCall } from "./icons";

export default function TopBar() {
  return (
    <div className="border-b border-[#123E78] bg-[#174A8F] text-white">
      <div className="flex h-10 w-full items-center px-4 text-sm sm:px-6 lg:px-10 2xl:px-16">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-white" />
            <span className="hidden sm:inline">Hotline:</span>
            <a href="tel:1900986868" className="font-bold text-white">
              1900 986 868
            </a>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <Ambulance className="h-4 w-4 text-white" />
            <span>Cấp cứu 24/7:</span>
            <a href="tel:19008896" className="font-bold text-white">
              1900 8896
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
