import type {IconProps} from "./icon-props";

export function LogoWide(props: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="4 4 82 24" {...props}>
      <path fillRule="evenodd" d="M4 4h14a8 8 0 0 1 3 15.4l7 8.6h-7.5L14 20h-2q-2 0-2 2v6H4v-6a8 8 0 0 1 8-8h6a2 2 0 0 0 0-4H4Z" />
      <path
        fillRule="evenodd"
        d="M31 4h6v24h-6Zm8.5 0H47l5.5 8L58 4h7.5l-9.2 11.8L65.8 28H58l-5.6-8.2-5.6 8.2h-7.6l9.4-12.2ZM68 4h6v16q0 2.5 2.5 2.5H86V28H75.5Q68 28 68 20.5Z"
      />
    </svg>
  );
}
