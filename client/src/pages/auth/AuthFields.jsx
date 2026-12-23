import { CircleAlert, Mail } from "lucide-react";
import Input from "../../components/forms/Input";

export function CompanyEmail(props) {
  return (
    <Input
      label="Company email"
      type="email"
      name="email"
      {...props}
      placeholder="name@pgel.in"
      icon={Mail}
      autoComplete="username"
      pattern=".+@[pP][gG][eE][lL][.][iI][nN]"
      title="Enter your @pgel.in company email"
      maxLength={254}
      required
    />
  );
}

export function FormError({ message }) {
  return message && (
    <div className="login-error" role="alert">
      <CircleAlert size={17} aria-hidden="true" />
      {message}
    </div>
  );
}
