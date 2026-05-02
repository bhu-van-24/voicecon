import { motion } from "framer-motion";

interface WaveformVisualizerProps {
  isActive: boolean;
  barCount?: number;
}

const WaveformVisualizer = ({ isActive, barCount = 24 }: WaveformVisualizerProps) => {
  return (
    <div className="flex items-center justify-center gap-[3px] h-12">
      {Array.from({ length: barCount }).map((_, i) => (
        <motion.div
          key={i}
          className="w-[3px] rounded-full bg-primary"
          animate={
            isActive
              ? {
                  height: [4, Math.random() * 32 + 8, 4],
                }
              : { height: 4 }
          }
          transition={
            isActive
              ? {
                  duration: 0.5 + Math.random() * 0.5,
                  repeat: Infinity,
                  repeatType: "reverse",
                  delay: i * 0.05,
                }
              : { duration: 0.3 }
          }
        />
      ))}
    </div>
  );
};

export default WaveformVisualizer;
