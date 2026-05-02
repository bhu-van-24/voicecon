import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";

interface ScoreRadarProps {
  scores: {
    accuracy: number;
    clarity: number;
    fluency: number;
    pronunciation: number;
    professionalTone: number;
  };
}

const ScoreRadar = ({ scores }: ScoreRadarProps) => {
  const data = [
    { subject: "Accuracy", value: Math.round(scores.accuracy || 0) },
    { subject: "Clarity", value: Math.round(scores.clarity || 0) },
    { subject: "Fluency", value: Math.round(scores.fluency || 0) },
    { subject: "Pronunciation", value: Math.round(scores.pronunciation || 0) },
    { subject: "Prof. Tone", value: Math.round(scores.professionalTone || 0) },
  ];

  return (
    <ResponsiveContainer width="100%" height={280}>
      <RadarChart data={data} cx="50%" cy="50%" outerRadius="75%">
        <PolarGrid stroke="hsl(var(--border))" />
        <PolarAngleAxis
          dataKey="subject"
          tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12, fontFamily: "DM Sans" }}
        />
        <PolarRadiusAxis
          angle={90}
          domain={[0, 10]}
          tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
        />
        <Radar
          name="Score"
          dataKey="value"
          stroke="hsl(var(--primary))"
          fill="hsl(var(--primary))"
          fillOpacity={0.2}
          strokeWidth={2}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
};

export default ScoreRadar;
