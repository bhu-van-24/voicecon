import { motion } from "framer-motion";

interface ScoreCardProps {
  label: string;
  score: number;
  maxScore?: number;
  delay?: number;
}

const ScoreCard = ({ label, score, maxScore = 100, delay = 0 }: ScoreCardProps) => {
  const percentage = (score / maxScore) * 100;
  const getColor = () => {
    if (percentage >= 70) return "bg-score-excellent";
    if (percentage >= 40) return "bg-score-good";
    return "bg-score-poor";
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="space-y-2"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-sm font-bold text-foreground">{Math.round(score)}/{maxScore}</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={{ delay: delay + 0.2, duration: 0.8, ease: "easeOut" }}
          className={`h-full rounded-full ${getColor()}`}
        />
      </div>
    </motion.div>
  );
};

export default ScoreCard;
