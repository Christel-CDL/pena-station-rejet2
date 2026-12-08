import { LoginForm } from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  return (
    <>
      <LoginForm />
      {erreur && (
        <p role="alert" style={{ textAlign: "center", color: "#8a2f0b", fontWeight: 600 }}>
          Ce lien n&apos;est plus valable. Demandez-en un nouveau.
        </p>
      )}
    </>
  );
}
