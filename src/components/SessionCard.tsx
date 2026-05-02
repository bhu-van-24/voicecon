import { motion } from "framer-motion";
import { Headphones, Clock, TrendingUp, BookOpen, Mic, Volume2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";

interface SessionCardProps {
  id: string;
  title: string;
  description: string;
  duration: string;
  score?: number;
  status: "completed" | "available" | "locked";
  onClick?: () => void;
  index?: number;
}

const SessionCard = ({ id, title, description, duration, score, status, onClick, index = 0 }: SessionCardProps) => {
  const navigate = useNavigate();

  const handleClick = () => {
    if (status === "locked") return;

    if (id === "essay") {
      navigate("/essay");
    } else if (id === "jam") {
      navigate("/just-a-minute");
    } else if (id === "read-aloud") {
      navigate("/read-aloud");
    } else if (onClick) {
      onClick();
    }
  };

  const getIcon = () => {
    if (id === "essay") return BookOpen;
    if (id === "jam") return Mic;
    if (id === "read-aloud") return Volume2;
    return Headphones;
  };

  const Icon = getIcon();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1, duration: 0.4 }}
    >
      <Card
        className={`cursor-pointer transition-all duration-300 hover:shadow-lg group ${
          status === "locked" ? "opacity-50 cursor-not-allowed" : "hover:-translate-y-1"
        }`}
        onClick={handleClick}
      >
        <CardContent className="p-6">
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center group-hover:bg-primary/10 transition-colors">
              <Icon className="w-5 h-5 text-primary" />
            </div>
            {status === "completed" && score !== undefined && (
              <div className="flex items-center gap-1 text-score-excellent text-sm font-semibold">
                <TrendingUp className="w-4 h-4" />
                {score}%
              </div>
            )}
            {status === "available" && (
              <span className="text-xs font-medium text-primary bg-accent px-2 py-1 rounded-full">
                Start
              </span>
            )}
          </div>
          <h3 className="font-semibold text-foreground mb-1">{title}</h3>
          <p className="text-sm text-muted-foreground mb-3">{description}</p>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="w-3 h-3" />
            {duration}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default SessionCard;
