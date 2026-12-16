
type InputProps = {
  label: string;
  placeholder: string;
  type: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
};

function Input({
  label,
  placeholder,
  type,
  name,
  value,
  onChange,
}: InputProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <label
        htmlFor={name}
        className="font-body text-xs sm:text-sm font-medium text-text-muted"
      >
        {label}
      </label>

      <input
        id={name}
        type={type}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required
        className="w-full min-w-0 rounded-md border border-border bg-background px-3 py-3 sm:px-4 text-sm sm:text-base text-text font-body outline-none placeholder:text-text-subtle focus:border-primary transition-colors"
      />
    </div>
  );
}

export default Input;
