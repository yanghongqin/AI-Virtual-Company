import { ErrorInfo, ErrorType, ErrorSeverity } from './types.js';

export class ErrorAnalyzer {
  // 分析错误类型
  static classifyError(errorMessage: string): ErrorInfo {
    // 根据错误消息内容判断错误类型
    const lowerMsg = errorMessage.toLowerCase();
    
    // 语法错误检测
    if (lowerMsg.includes('syntax error') || 
        lowerMsg.includes('unexpected token') || 
        lowerMsg.includes('parse error')) {
      return {
        type: 'syntax_error',
        message: errorMessage,
        severity: this.estimateSeverity(errorMessage),
        autoFixable: false
      };
    }
    
    // 类型错误检测
    if (lowerMsg.includes('type') && (lowerMsg.includes('error') || lowerMsg.includes('mismatch'))) {
      return {
        type: 'type_error',
        message: errorMessage,
        severity: this.estimateSeverity(errorMessage),
        autoFixable: true
      };
    }
    
    // 依赖错误检测
    if (lowerMsg.includes('cannot find module') || 
        lowerMsg.includes('module not found') ||
        lowerMsg.includes('import') || 
        lowerMsg.includes('export')) {
      return {
        type: 'dependency_error',
        message: errorMessage,
        severity: 'high',
        autoFixable: false
      };
    }
    
    // 测试失败检测
    if (lowerMsg.includes('test failed') || 
        lowerMsg.includes('assertion') || 
        lowerMsg.includes('expect')) {
      return {
        type: 'test_failure',
        message: errorMessage,
        severity: this.estimateSeverity(errorMessage),
        autoFixable: true
      };
    }
    
    // 运行时错误检测
    return {
      type: 'runtime_error',
      message: errorMessage,
      severity: this.estimateSeverity(errorMessage),
      autoFixable: false
    };
  }
  
  // 估计错误严重度
  private static estimateSeverity(errorMessage: string): ErrorSeverity {
    const lowerMsg = errorMessage.toLowerCase();
    
    // 高严重度关键词
    if (lowerMsg.includes('critical') || 
        lowerMsg.includes('fatal') || 
        lowerMsg.includes('cannot find module') ||
        lowerMsg.includes('undefined is not a function') ||
        lowerMsg.includes('is not defined') ||
        errorMessage.includes('Cannot find name \'(Map|Set|Promise|console)\'')) {
      return 'high';
    }
    
    // 中等严重度关键词
    if (lowerMsg.includes('warning') || 
        lowerMsg.includes('deprecated') || 
        lowerMsg.includes('failed to') ||
        lowerMsg.includes('missing')) {
      return 'medium';
    }
    
    // 默认为低严重度
    return 'low';
  }
  
  // 分析错误原因（方案A）
  static analyzeCause(errors: ErrorInfo[]): {
    type: 'environment' | 'code_quality' | 'external';
    confidence: number;
    reason: string;
  } {
    // 环境配置问题特征
    const environmentPatterns = [
      /Cannot find name '(Map|Set|Promise|console)'/,
      /Cannot find module/,
      /NodeNext.*\.js/,
      /module resolver/,
      /typescript config/,
      /package manager/,
      /node version/,
      /npm install/
    ];
    
    // 外部依赖问题特征
    const externalPatterns = [
      /network error/,
      /timeout/,
      /connection refused/,
      /fetch failed/,
      /api error/,
      /server error/
    ];
    
    let envMatchCount = 0;
    let extMatchCount = 0;
    
    for (const error of errors) {
      const message = error.message;
      
      if (environmentPatterns.some(pattern => pattern.test(message))) {
        envMatchCount++;
      }
      
      if (externalPatterns.some(pattern => pattern.test(message))) {
        extMatchCount++;
      }
    }
    
    // 计算匹配比例
    const totalErrors = errors.length;
    if (totalErrors === 0) {
      return {
        type: 'code_quality',
        confidence: 1.0,
        reason: 'No errors to analyze'
      };
    }
    
    const envRatio = envMatchCount / totalErrors;
    const extRatio = extMatchCount / totalErrors;
    
    // 判断主要错误类型
    if (envRatio >= 0.5) {
      return {
        type: 'environment',
        confidence: Math.min(0.95, envRatio + 0.2),
        reason: `Environment configuration issues detected (${envMatchCount}/${totalErrors} errors)`
      };
    } else if (extRatio >= 0.3) {
      return {
        type: 'external',
        confidence: Math.min(0.90, extRatio + 0.2),
        reason: `External dependency issues detected (${extMatchCount}/${totalErrors} errors)`
      };
    } else {
      return {
        type: 'code_quality',
        confidence: Math.max(0.6, 1 - envRatio - extRatio),
        reason: `Code quality issues detected (${totalErrors - envMatchCount - extMatchCount}/${totalErrors} errors)`
      };
    }
  }
  
  // 统计错误分布
  static getDistribution(errors: ErrorInfo[]): Record<ErrorType, number> {
    const distribution: Record<ErrorType, number> = {
      syntax_error: 0,
      type_error: 0,
      dependency_error: 0,
      test_failure: 0,
      runtime_error: 0
    };
    
    for (const error of errors) {
      distribution[error.type]++;
    }
    
    return distribution;
  }
}