import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Brain, Target, TrendingUp, Lightbulb, CheckCircle, AlertCircle } from "lucide-react";
import { AIService, ComprehensiveReview } from "@/lib/aiService";

interface SessionReview {
  sessionId: string;
  sessionType: 'essay' | 'just_a_minute' | 'conversation';
  topic: string;
  score: number;
  content: string;
  feedback: Record<string, unknown>;
  aiAnalysis: ComprehensiveReview;
}

const Review = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('sessionId');

  const [review, setReview] = useState<SessionReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    if (sessionId && user) {
      fetchSessionReview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, user]);

  const fetchSessionReview = async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: sessionData, error } = await (supabase.from('sessions') as any)
        .select('*')
        .eq('id', sessionId)
        .eq('user_id', user!.id)
        .single();

      if (error || !sessionData) {
        console.error('Session not found:', error);
        navigate('/');
        return;
      }

      const storedAnalysis = sessionData.feedback?.analysis;
      const storedReview = sessionData.feedback?.review;
      const finalReview = storedReview || await generateAIAnalysis(sessionData);

      setReview({
        sessionId: sessionData.id,
        sessionType: sessionData.type,
        topic: sessionData.topic,
        score: sessionData.score || 0,
        content: sessionData.content || '',
        feedback: sessionData.feedback,
        aiAnalysis: finalReview,
      });
    } catch (error) {
      console.error('Error fetching session review:', error);
    } finally {
      setLoading(false);
    }
  };

  const generateAIAnalysis = async (sessionData: {
    type: string;
    score: number;
    topic: string;
    content?: string;
  }) => {
    setAnalyzing(true);

    try {
      // Generate comprehensive AI analysis using Google AI
      const aiAnalysis = await AIService.generateComprehensiveReview(
        sessionData.type as 'essay' | 'just_a_minute' | 'conversation',
        sessionData.topic,
        sessionData.content || '',
        sessionData.score,
        {}
      );

      setAnalyzing(false);
      return aiAnalysis;
    } catch (error) {
      console.error('Error generating AI analysis:', error);
      // Fallback to mock analysis
      setAnalyzing(false);
      return AIService.getMockComprehensiveReview(
        sessionData.type as 'essay' | 'just_a_minute' | 'conversation',
        sessionData.score
      );
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading your session review...</p>
        </div>
      </div>
    );
  }

  if (!review) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">Session review not found.</p>
          <Button onClick={() => navigate('/')} className="mt-4">
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-green-600";
    if (score >= 60) return "text-yellow-600";
    return "text-red-600";
  };

  const getScoreBg = (score: number) => {
    if (score >= 80) return "bg-green-50 border-green-200";
    if (score >= 60) return "bg-yellow-50 border-yellow-200";
    return "bg-red-50 border-red-200";
  };

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate("/")} className="p-2">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <Brain className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold">Session Review & Analysis</h1>
          </div>
        </div>

        {/* Session Overview */}
        <Card className={`border-2 ${getScoreBg(review.score)}`}>
          <CardHeader>
            <div className="flex justify-between items-start">
              <div>
                <CardTitle className="text-lg">
                  {review.sessionType === 'essay' ? 'Essay Writing' :
                   review.sessionType === 'just_a_minute' ? 'Just a Minute' : 'Conversation'} Session
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">{review.topic}</p>
              </div>
              <div className={`text-3xl font-bold ${getScoreColor(review.score)}`}>
                {review.score}/100
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold mb-2">Overall Assessment</h4>
                <p className="text-sm leading-relaxed">{review.aiAnalysis.overallAssessment}</p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                {/* Skill Breakdown */}
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <Target className="h-4 w-4" />
                    Skill Breakdown
                  </h4>
                  <div className="space-y-3">
                    {Object.entries(review.aiAnalysis.skillBreakdown).map(([skill, score]) => (
                      <div key={skill} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="capitalize">{skill.replace(/([A-Z])/g, ' $1').trim()}</span>
                          <span className="font-medium">{score}%</span>
                        </div>
                        <Progress value={score} className="h-2" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Stats */}
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" />
                    Session Stats
                  </h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Session Type:</span>
                      <span className="font-medium capitalize">
                        {review.sessionType.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Completed:</span>
                      <span className="font-medium">
                        {new Date().toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Performance:</span>
                      <span className={`font-medium ${getScoreColor(review.score)}`}>
                        {review.score >= 80 ? 'Excellent' : review.score >= 60 ? 'Good' : 'Needs Improvement'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* AI Analysis */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Strengths */}
          <Card>
            <CardHeader>
              <CardTitle className="text-green-600 flex items-center gap-2">
                <CheckCircle className="h-5 w-5" />
                Strengths
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {review.aiAnalysis.strengths.map((strength, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                    <span>{strength}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Areas for Improvement */}
          <Card>
            <CardHeader>
              <CardTitle className="text-orange-600 flex items-center gap-2">
                <AlertCircle className="h-5 w-5" />
                Areas for Improvement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {review.aiAnalysis.areasForImprovement.map((area, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <AlertCircle className="h-4 w-4 text-orange-500 mt-0.5 flex-shrink-0" />
                    <span>{area}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* Specific Tips */}
        <Card>
          <CardHeader>
            <CardTitle className="text-blue-600 flex items-center gap-2">
              <Lightbulb className="h-5 w-5" />
              Specific Tips for Improvement
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              {review.aiAnalysis.specificTips.map((tip, i) => (
                <div key={i} className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <Lightbulb className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
                  <span className="text-sm">{tip}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Next Steps & Practice */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-purple-600">Next Steps</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-2">
                {review.aiAnalysis.nextSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="bg-purple-100 text-purple-600 rounded-full w-5 h-5 flex items-center justify-center text-xs font-medium flex-shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-indigo-600">Recommended Practice</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {review.aiAnalysis.recommendedPractice.map((practice, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <div className="w-2 h-2 bg-indigo-500 rounded-full mt-2 flex-shrink-0"></div>
                    <span>{practice}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-center gap-4">
          <Button onClick={() => navigate('/')} variant="outline">
            Back to Dashboard
          </Button>
          <Button
            onClick={() => {
              if (review.sessionType === 'essay') navigate('/essay');
              else if (review.sessionType === 'just_a_minute') navigate('/just-a-minute');
              else navigate('/session');
            }}
          >
            Practice Again
          </Button>
          <Button onClick={() => navigate('/')} className="bg-primary">
            Continue Learning
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Review;