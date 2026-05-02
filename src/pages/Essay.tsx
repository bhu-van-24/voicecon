import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Send, BookOpen } from "lucide-react";
import { AIService, ComprehensiveReview, EssayAnalysis, evaluateEssayDirect } from "@/lib/aiService";
const essayTopics = [
  "The impact of artificial intelligence on job markets in the next decade",
  "Climate change: Challenges and opportunities for sustainable development",
  "The role of social media in shaping public opinion",
  "Ethics in genetic engineering and human enhancement",
  "The future of remote work and its implications for urban planning",
  "Digital privacy in the age of big data and surveillance",
  "The importance of mental health awareness in modern society",
  "Renewable energy transition: Economic and environmental considerations",
  "Cultural globalization and its effects on local traditions",
  "The psychology of decision-making in high-stakes situations"
];

const Essay = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [topic, setTopic] = useState("");
  const [essay, setEssay] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<EssayAnalysis | null>(null);
  const [review, setReview] = useState<ComprehensiveReview | null>(null);
  const [wordCount, setWordCount] = useState(0);
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    // Select random topic
    const randomTopic = essayTopics[Math.floor(Math.random() * essayTopics.length)];
    setTopic(randomTopic);
  }, []);

  useEffect(() => {
    const words = essay.trim().split(/\s+/).filter(word => word.length > 0);
    setWordCount(words.length);
  }, [essay]);

  const handleSubmit = async () => {
    if (!user || wordCount < 250) return;

    setIsSubmitting(true);
    try {
      const aiAnalysis = await evaluateEssayDirect(topic, essay);

      const comprehensiveReview = await AIService.generateComprehensiveReview(
        'essay',
        topic,
        essay,
        aiAnalysis.score,
        aiAnalysis
      );

      setReview(comprehensiveReview);

      // Save to database
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: sessionData } = await (supabase.from('sessions') as any).insert({
        user_id: user.id,
        type: 'essay',
        topic,
        content: essay,
        score: aiAnalysis.score,
        feedback: {
          analysis: aiAnalysis,
          review: comprehensiveReview
        }
      }).select().single();

      if (sessionData) {
        setSessionId(sessionData.id);
      }

      // Update user progress
      const { data: currentProgress } = await supabase
        .from('user_progress')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (currentProgress) {
        const progress = currentProgress as {
          sessions_completed: number;
          total_score: number;
          best_score: number;
        };
        const newSessions = progress.sessions_completed + 1;
        const newTotalScore = progress.total_score + aiAnalysis.score;
        const newBestScore = Math.max(progress.best_score, aiAnalysis.score);

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase.from('user_progress') as any).update({
          sessions_completed: newSessions,
          total_score: newTotalScore,
          best_score: newBestScore,
          updated_at: new Date().toISOString(),
        }).eq('user_id', user.id);

        // Add to past sessions
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase.from('past_sessions') as any).insert({
          user_id: user.id,
          date: new Date().toISOString().split('T')[0],
          overall: aiAnalysis.score,
          accuracy: aiAnalysis.skillBreakdown.accuracy,
          clarity: aiAnalysis.skillBreakdown.clarity,
          fluency: aiAnalysis.skillBreakdown.fluency,
          pronunciation: aiAnalysis.skillBreakdown.pronunciation,
          professional_tone: aiAnalysis.skillBreakdown.professionalTone,
        });
      }

      setFeedback(aiAnalysis);
    } catch (error) {
      console.error('Error submitting essay:', error);
      setFeedback({
        score: 0,
        strengths: [],
        improvements: ['Evaluation failed.'],
        detailed_feedback: 'Failed to connect to the evaluation engine.',
        skillBreakdown: { accuracy:0, clarity:0, fluency:0, pronunciation:0, professionalTone:0 }
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const progressPercentage = Math.min((wordCount / 300) * 100, 100);

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate("/")} className="p-2">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold">Essay Writing</h1>
          </div>
        </div>

        {/* Topic Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Topic</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-base leading-relaxed">{topic}</p>
          </CardContent>
        </Card>

        {/* Essay Input */}
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <CardTitle>Your Essay</CardTitle>
              <div className="text-sm text-muted-foreground">
                {wordCount}/300 words
              </div>
            </div>
            <Progress value={progressPercentage} className="w-full" />
          </CardHeader>
          <CardContent>
            <Textarea
              placeholder="Write your essay here... (250-300 words)"
              value={essay}
              onChange={(e) => setEssay(e.target.value)}
              className="min-h-[400px] resize-none"
              disabled={isSubmitting || !!feedback}
            />
          </CardContent>
        </Card>

        {/* Submit Button */}
        {!feedback && (
          <div className="flex justify-center">
            <Button
              onClick={handleSubmit}
              disabled={wordCount < 250 || isSubmitting}
              size="lg"
              className="px-8"
            >
              {isSubmitting ? "Evaluating..." : "Submit Essay"}
              <Send className="ml-2 h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Feedback */}
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <Card>
              <CardHeader>
                <CardTitle className="text-green-600">Score: {feedback.score}/100</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h4 className="font-semibold text-green-600 mb-2">Strengths</h4>
                  <ul className="list-disc list-inside space-y-1">
                    {feedback.strengths.map((strength: string, i: number) => (
                      <li key={i} className="text-sm">{strength}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-orange-600 mb-2">Areas for Improvement</h4>
                  <ul className="list-disc list-inside space-y-1">
                    {feedback.improvements.map((improvement: string, i: number) => (
                      <li key={i} className="text-sm">{improvement}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold mb-2">Detailed Feedback</h4>
                  <p className="text-sm leading-relaxed">{feedback.detailed_feedback}</p>
                </div>
              </CardContent>
            </Card>

            {review && (
              <Card className="bg-slate-50 border border-slate-200">
                <CardHeader>
                  <CardTitle className="text-blue-600">AI Session Review</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <h4 className="font-semibold">Overall Assessment</h4>
                    <p className="text-sm leading-relaxed">{review.overallAssessment}</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <h5 className="font-semibold">Profile Strengths</h5>
                      <ul className="list-disc list-inside text-sm">
                        {review.strengths.map((item, i) => (
                          <li key={`strength-${i}`}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h5 className="font-semibold">Areas for Improvement</h5>
                      <ul className="list-disc list-inside text-sm">
                        {review.areasForImprovement.map((item, i) => (
                          <li key={`improve-${i}`}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div>
                    <h5 className="font-semibold">Actionable Tips</h5>
                    <ol className="list-decimal list-inside text-sm">
                      {review.specificTips.map((tip, i) => (
                        <li key={`tip-${i}`}>{tip}</li>
                      ))}
                    </ol>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="flex justify-center gap-4">
              <Button onClick={() => navigate("/")} variant="outline">
                Back to Dashboard
              </Button>
              <Button onClick={() => window.location.reload()}>
                Try Another Essay
              </Button>
              <Button
                onClick={() => navigate(`/review?sessionId=${sessionId}`)}
                className="bg-primary"
              >
                View Detailed Review
              </Button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default Essay;