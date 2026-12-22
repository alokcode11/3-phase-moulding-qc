import { LoaderCircle } from "lucide-react";
import "./Loader.css";

function Loader({
  message = "Loading...",
}) {
  return (
    <div
      className="page-loader"
      role="status"
      aria-live="polite"
    >
      <LoaderCircle
        className="page-loader-icon"
        size={38}
        aria-hidden="true"
      />

      <p>{message}</p>
    </div>
  );
}

export default Loader;