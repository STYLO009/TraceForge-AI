import { Bento } from "@/components/landing/bento";
import { LandingFooter as Footer } from "@/components/landing/footer";
import { LandingHeader as Header } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Principles } from "@/components/landing/principles";

export default function LandingPage() {
  return (
    // transparent: the root layout's AmbientBackdrop (aurora stage) shows through
    <div className="min-h-dvh">
      <Header />
      <main id="main">
        <Hero />
        <Bento />
        <HowItWorks />
        <Principles />
      </main>
      <Footer />
    </div>
  );
}
