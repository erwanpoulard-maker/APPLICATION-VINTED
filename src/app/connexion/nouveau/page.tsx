import { LogoV } from "@/components/ui/icons";
import { NewPasswordForm } from "./form";

export const metadata = { title: "Nouveau mot de passe" };

export default function NewPasswordPage() {
  return (
    <main className="rv-porte">
      <h1 aria-label="Vendia">
        <LogoV />
        <span aria-hidden="true">ENDIA</span>
      </h1>
      <div className="rv-porte-papier">
        <h2 className="m-0 mb-5 text-[26px] leading-tight font-bold">Choisir votre mot de passe</h2>
        <NewPasswordForm />
      </div>
    </main>
  );
}
