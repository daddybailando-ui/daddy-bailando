import { ForgotForm } from "./ForgotForm";

export default function AdminForgotPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-16">
      <h1 className="type-h1">Set a new password</h1>
      <p className="text-soft">Enter your admin email. If it is on the list, we will send a link.</p>
      <ForgotForm />
    </div>
  );
}
