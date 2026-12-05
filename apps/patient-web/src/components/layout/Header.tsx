import MainHeader from "./MainHeader";
import TopBar from "./TopBar";

export default function Header() {
  return (
    <div className="sticky top-0 z-50">
      <TopBar />
      <MainHeader />
    </div>
  );
}