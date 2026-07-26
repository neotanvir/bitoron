import Logo from "@/components/layout/Logo";
import SearchBar from "@/components/layout/SearchBar";
import HeaderActions from "@/components/layout/HeaderActions";
import Container from "@/components/ui/Container";

export default function SiteHeader() {
  return (
    <div className="border-b border-gray-100 bg-white">
      <Container className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:gap-6 md:py-4">
        <div className="flex items-center justify-between gap-4 md:contents">
          <Logo />
          <div className="md:hidden">
            <HeaderActions />
          </div>
        </div>

        <SearchBar className="order-3 flex-1 md:order-none md:max-w-2xl lg:max-w-3xl" />

        <div className="hidden md:block">
          <HeaderActions />
        </div>
      </Container>
    </div>
  );
}
