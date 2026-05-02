import { CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

const Verified = () => {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ background: "var(--gradient-hero)" }}
    >
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-md bg-card shadow-xl rounded-xl p-8 text-center"
      >
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-10 h-10 text-green-600" />
        </div>
        <h1 className="text-2xl font-bold text-card-foreground mb-2">
          Email Verified
        </h1>
        <p className="text-muted-foreground mb-6">
          Your email has been successfully verified. You can now close this window and return to your application.
        </p>
      </motion.div>
    </div>
  );
};

export default Verified;
