import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import TeacherGuide from "./pages/TeacherGuide";
import NotFound from "./pages/NotFound";

const routerBasename = (() => {
  const b = import.meta.env.BASE_URL.replace(/\/$/, "");
  return b === "" ? undefined : b;
})();

const App = () => (
  <TooltipProvider>
    <Toaster />
    <BrowserRouter basename={routerBasename}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/opetajale" element={<TeacherGuide />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </TooltipProvider>
);

export default App;
