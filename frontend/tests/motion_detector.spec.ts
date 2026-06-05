import { describe, it, expect } from 'vitest'
import { useMotionDetector } from '../composables/useMotionDetector'

describe('useMotionDetector composable', () => {
  it('should initialize with correct default states', () => {
    const { isMoving, motionScore, isStable, stabilityProgress } = useMotionDetector()
    expect(isMoving.value).toBe(false)
    expect(motionScore.value).toBe(0)
    expect(isStable.value).toBe(true)
    expect(stabilityProgress.value).toBe(0)
  })

  it('should expose the start and stop detection API functions', () => {
    const { startDetection, stopDetection } = useMotionDetector()
    expect(typeof startDetection).toBe('function')
    expect(typeof stopDetection).toBe('function')
  })

  it('should stop detection and reset states correctly', () => {
    const { stopDetection, isMoving, motionScore } = useMotionDetector()
    
    // Call stopDetection to ensure it doesn't crash and cleans up references
    expect(() => {
      stopDetection()
    }).not.toThrow()

    // Values should remain clean and default
    expect(isMoving.value).toBe(false)
    expect(motionScore.value).toBe(0)
  })
})
