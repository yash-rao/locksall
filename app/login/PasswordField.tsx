import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import styles from "./LoginClient.module.css";

type PasswordFieldProps = {
  value: string;
  onChange: (value: string) => void;
  newPassword?: boolean;
};

export default function PasswordField({ value, onChange, newPassword }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const score = value.length < 8 ? 0 : 1 + [
    /[a-z]/.test(value) && /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor="password">{newPassword ? "New password" : "Password"}</label>
        {!newPassword && <Link href="/forgot-password">Forgot password?</Link>}
      </div>
      <div className={styles.password}>
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          required
          minLength={newPassword ? 8 : undefined}
          placeholder={newPassword ? "Create a password" : "Enter your password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={newPassword ? "new-password" : "current-password"}
          aria-describedby={newPassword ? "password-hint" : undefined}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
        </button>
      </div>
      {newPassword && (
        <div className={styles.meter}>
          <div aria-hidden="true">
            {[1, 2, 3, 4].map((i) => <span key={i} className={i <= score ? styles.filled : ""} />)}
          </div>
          <p id="password-hint">
            {value && ["Too short. ", "Weak. ", "Fair. ", "Good. ", "Strong. "][score]}
            Use at least 8 characters.
          </p>
        </div>
      )}
    </div>
  );
}
