import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, TrendingUp, Target, Award, BookOpen, Mic, MessageSquare, Brain } from "lucide-react";
import { AIService } from "@/lib/aiService";

interface UserSession {
  id: string;
  type: 'essay' | 'just_a_minute' | 'conversation';
  topic: string;
  score: number;
  content: string;
  feedback: Record<string, unknown>;
  created_at: string;
}

interface ComprehensiveAnalysis {
  overallProgress: {
    totalSessions: number;
    averageScore: number;
    improvementTrend: 'improving' | 'stable' | 'declining';
    bestScore: number;
    recentScore: number;
  };
  skillDevelopment: {
    accuracy: { current: number; trend: 'up' | 'down' | 'stable' };
    clarity: { current: number; trend: 'up' | 'down' | 'stable' };
    fluency: { current: number; trend: 'up' | 'down' | 'stable' };
    pronunciation: { current: number; trend: 'up' | 'down' | 'stable' };
    professionalTone: { current: number; trend: 'up' | 'down' | 'stable' };
  };
  sessionTypePerformance: {
    essay: { count: number; averageScore: number; bestScore: number };
    just_a_minute: { count: number; averageScore: number; bestScore: number };
    conversation: { count: number; averageScore: number; bestScore: number };
  };
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  nextMilestones: string[];
  personalizedTips: string[];
}

const ComprehensiveAnalysis = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<ComprehensiveAnalysis | null>(null);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  const generateComprehensiveAnalysis = useCallback(async (userSessions: UserSession[]) => {
    setAnalyzing(true);
    try {
      // Calculate basic statistics
      const totalSessions = userSessions.length;
      const scores = userSessions.map(s => s.score);
      const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length;
      const bestScore = Math.max(...scores);
      const recentSessions = userSessions.slice(0, 5);
      const recentAverage = recentSessions.reduce((a, b) => a + b.score, 0) / recentSessions.length;

      // Calculate improvement trend
      const firstHalf = userSessions.slice(-Math.ceil(totalSessions / 2));
      const secondHalf = userSessions.slice(0, Math.floor(totalSessions / 2));
      const firstHalfAvg = firstHalf.reduce((a, b) => a + b.score, 0) / firstHalf.length;
      const secondHalfAvg = secondHalf.reduce((a, b) => a + b.score, 0) / secondHalf.length;
      const improvement = secondHalfAvg - firstHalfAvg;

      let improvementTrend: 'improving' | 'stable' | 'declining' = 'stable';
      if (improvement > 5) improvementTrend = 'improving';
      else if (improvement < -5) improvementTrend = 'declining';

      // Session type performance
      const essaySessions = userSessions.filter(s => s.type === 'essay');
      const jamSessions = userSessions.filter(s => s.type === 'just_a_minute');
      const convSessions = userSessions.filter(s => s.type === 'conversation');

      const calculateTypeStats = (sessions: UserSession[]) => ({
        count: sessions.length,
        averageScore: sessions.length > 0 ? sessions.reduce((a, b) => a + b.score, 0) / sessions.length : 0,
        bestScore: sessions.length > 0 ? Math.max(...sessions.map(s => s.score)) : 0
      });

      // Use AI to generate comprehensive analysis
      const aiAnalysis = await AIService.generateComprehensiveUserAnalysis(userSessions);

      const comprehensiveAnalysis: ComprehensiveAnalysis = {
        overallProgress: {
          totalSessions,
          averageScore: Math.round(averageScore),
          improvementTrend,
          bestScore,
          recentScore: Math.round(recentAverage)
        },
        skillDevelopment: aiAnalysis.skillDevelopment,
        sessionTypePerformance: {
          essay: calculateTypeStats(essaySessions),
          just_a_minute: calculateTypeStats(jamSessions),
          conversation: calculateTypeStats(convSessions)
        },
        strengths: aiAnalysis.strengths,
        weaknesses: aiAnalysis.weaknesses,
        recommendations: aiAnalysis.recommendations,
        nextMilestones: aiAnalysis.nextMilestones,
        personalizedTips: aiAnalysis.personalizedTips
      };

      setAnalysis(comprehensiveAnalysis);
    } catch (error) {
      console.error('Error generating comprehensive analysis:', error);
      // Fallback to basic analysis
      setAnalysis(getFallbackAnalysis(userSessions));
    } finally {
      setLoading(false);
      setAnalyzing(false);
    }
  }, []);

  const fetchUserSessions = useCallback(async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: sessionsData, error } = await (supabase.from('sessions') as any)
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching sessions:', error);
        return;
      }

      setSessions(sessionsData || []);
      if (sessionsData && sessionsData.length > 0) {
        await generateComprehensiveAnalysis(sessionsData);
      } else {
        setLoading(false);
      }
    } catch (error) {
      console.error('Error fetching user sessions:', error);
      setLoading(false);
    }
  }, [user, generateComprehensiveAnalysis]);

  useEffect(() => {
    if (!user) return;

    fetchUserSessions();

    const channel = supabase
      .channel('realtime-comprehensive-analysis')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions', filter: `user_id=eq.${user.id}` },
        () => fetchUserSessions()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_progress', filter: `user_id=eq.${user.id}` },
        () => fetchUserSessions()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchUserSessions]);

  const getFallbackAnalysis = (userSessions: UserSession[]): ComprehensiveAnalysis => {
    const totalSessions = userSessions.length;
    const scores = userSessions.map(s => s.score);
    const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length;

    return {
      overallProgress: {
        totalSessions,
        averageScore: Math.round(averageScore),
        improvementTrend: 'stable',
        bestScore: Math.max(...scores),
        recentScore: Math.round(averageScore)
      },
      skillDevelopment: {
        accuracy: { current: 75, trend: 'stable' },
        clarity: { current: 72, trend: 'stable' },
        fluency: { current: 70, trend: 'stable' },
        pronunciation: { current: 78, trend: 'stable' },
        professionalTone: { current: 73, trend: 'stable' }
      },
      sessionTypePerformance: {
        essay: { count: 0, averageScore: 0, bestScore: 0 },
        just_a_minute: { count: 0, averageScore: 0, bestScore: 0 },
        conversation: { count: 0, averageScore: 0, bestScore: 0 }
      },
      strengths: ["Consistent participation", "Willingness to practice"],
      weaknesses: ["Need more diverse practice", "Could benefit from targeted exercises"],
      recommendations: ["Continue practicing regularly", "Focus on weak areas", "Try different session types"],
      nextMilestones: ["Complete 10 more sessions", "Achieve average score of 80+", "Master one skill area"],
      personalizedTips: ["Practice daily", "Record and review sessions", "Seek feedback from peers"]
    };
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Analyzing your progress...</p>
        </div>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Brain className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No sessions found to analyze.</p>
          <Button onClick={() => navigate('/')} className="mt-4">
            Start Your First Session
          </Button>
        </div>
      </div>
    );
  }

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up': return <TrendingUp className="h-4 w-4 text-green-500" />;
      case 'down': return <TrendingUp className="h-4 w-4 text-red-500 rotate-180" />;
      default: return <div className="h-4 w-4 rounded-full bg-gray-400"></div>;
    }
  };

  const getSessionTypeIcon = (type: string) => {
    switch (type) {
      case 'essay': return <BookOpen className="h-5 w-5" />;
      case 'just_a_minute': return <Mic className="h-5 w-5" />;
      default: return <MessageSquare className="h-5 w-5" />;
    }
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
            <h1 className="text-2xl font-bold">Comprehensive Progress Analysis</h1>
          </div>
        </div>

        {/* Overall Progress */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5" />
              Overall Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-primary">{analysis.overallProgress.totalSessions}</div>
                <div className="text-sm text-muted-foreground">Total Sessions</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-blue-600">{analysis.overallProgress.averageScore}</div>
                <div className="text-sm text-muted-foreground">Average Score</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-green-600">{analysis.overallProgress.bestScore}</div>
                <div className="text-sm text-muted-foreground">Best Score</div>
              </div>
              <div className="text-center">
                <div className={`text-3xl font-bold ${analysis.overallProgress.improvementTrend === 'improving' ? 'text-green-600' : analysis.overallProgress.improvementTrend === 'declining' ? 'text-red-600' : 'text-gray-600'}`}>
                  {analysis.overallProgress.improvementTrend === 'improving' ? '↗' : analysis.overallProgress.improvementTrend === 'declining' ? '↘' : '→'}
                </div>
                <div className="text-sm text-muted-foreground">Trend</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Skill Development */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5" />
              Skill Development
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(analysis.skillDevelopment).map(([skill, data]) => (
                <div key={skill} className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="capitalize font-medium">{skill.replace(/([A-Z])/g, ' $1').trim()}</span>
                    <div className="flex items-center gap-2">
                      {getTrendIcon(data.trend)}
                      <span className="font-bold">{data.current}%</span>
                    </div>
                  </div>
                  <Progress value={data.current} className="h-2" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Session Type Performance */}
        <Card>
          <CardHeader>
            <CardTitle>Session Type Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-4">
              {Object.entries(analysis.sessionTypePerformance).map(([type, stats]) => (
                <div key={type} className="text-center p-4 border rounded-lg">
                  <div className="flex items-center justify-center gap-2 mb-2">
                    {getSessionTypeIcon(type)}
                    <span className="font-medium capitalize">
                      {type.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="space-y-1 text-sm">
                    <div>Sessions: <span className="font-bold">{stats.count}</span></div>
                    <div>Avg Score: <span className="font-bold">{stats.averageScore ? Math.round(stats.averageScore) : 0}</span></div>
                    <div>Best: <span className="font-bold">{stats.bestScore}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Strengths and Weaknesses */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-green-600">Your Strengths</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {analysis.strengths.map((strength, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <div className="w-2 h-2 bg-green-500 rounded-full mt-2 flex-shrink-0"></div>
                    <span>{strength}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-orange-600">Areas for Improvement</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {analysis.weaknesses.map((weakness, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <div className="w-2 h-2 bg-orange-500 rounded-full mt-2 flex-shrink-0"></div>
                    <span>{weakness}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* Recommendations */}
        <Card>
          <CardHeader>
            <CardTitle className="text-blue-600">Personalized Recommendations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              {analysis.recommendations.map((recommendation, i) => (
                <div key={i} className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0"></div>
                  <span className="text-sm">{recommendation}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Next Milestones */}
        <Card>
          <CardHeader>
            <CardTitle className="text-purple-600">Next Milestones</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {analysis.nextMilestones.map((milestone, i) => (
                <div key={i} className="flex items-center gap-3 p-3 bg-purple-50 rounded-lg border border-purple-200">
                  <div className="bg-purple-100 text-purple-600 rounded-full w-6 h-6 flex items-center justify-center text-sm font-medium">
                    {i + 1}
                  </div>
                  <span className="text-sm">{milestone}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Personalized Tips */}
        <Card>
          <CardHeader>
            <CardTitle className="text-indigo-600">Daily Practice Tips</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              {analysis.personalizedTips.map((tip, i) => (
                <div key={i} className="flex items-start gap-3 p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                  <div className="w-2 h-2 bg-indigo-500 rounded-full mt-2 flex-shrink-0"></div>
                  <span className="text-sm">{tip}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="flex justify-center gap-4">
          <Button onClick={() => navigate('/')} variant="outline">
            Back to Dashboard
          </Button>
          <Button onClick={() => navigate('/essay')} className="bg-primary">
            Start Essay Practice
          </Button>
          <Button onClick={() => navigate('/just-a-minute')} className="bg-primary">
            Start JAM Practice
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ComprehensiveAnalysis;