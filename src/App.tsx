import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import Index from "./pages/Index.tsx";
import Session from "./pages/Session.tsx";
import Essay from "./pages/Essay.tsx";
import JustAMinute from "./pages/JustAMinute.tsx";
import ReadAloud from "./pages/ReadAloud.tsx";
import Review from "./pages/Review.tsx";
import ComprehensiveAnalysis from "./pages/ComprehensiveAnalysis.tsx";
import Login from "./pages/Login.tsx";
import NotFound from "./pages/NotFound.tsx";
import Verified from "./pages/Verified.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/verified" element={<Verified />} />
            <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
            <Route path="/session" element={<ProtectedRoute><Session /></ProtectedRoute>} />
            <Route path="/essay" element={<ProtectedRoute><Essay /></ProtectedRoute>} />
            <Route path="/just-a-minute" element={<ProtectedRoute><JustAMinute /></ProtectedRoute>} />
            <Route path="/read-aloud" element={<ProtectedRoute><ReadAloud /></ProtectedRoute>} />
            <Route path="/review" element={<ProtectedRoute><Review /></ProtectedRoute>} />
            <Route path="/analysis" element={<ProtectedRoute><ComprehensiveAnalysis /></ProtectedRoute>} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
