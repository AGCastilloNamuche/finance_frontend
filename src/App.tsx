import "./App.css";
import "./components/Toast/Toast.css";
import AppRouter from "./plugins/router";
import { ToastProvider } from "./components/Toast/ToastContext";
import ToastContainer from "./components/Toast/ToastContainer";

function App() {
  return (
    <ToastProvider>
      <AppRouter />
      <ToastContainer />
    </ToastProvider>
  );
}

export default App;
