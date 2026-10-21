import { describe, it, expect } from 'vitest'
import {
  AUTOMATION_TEMPLATES,
  getTemplate,
  type TemplateSlug,
} from './templates'

describe('automation templates', () => {
  it('exposes all expected starter templates including real estate', () => {
    const slugs: TemplateSlug[] = [
      'welcome_message',
      'out_of_office',
      'lead_qualifier',
      'follow_up_reminder',
      'real_estate_lead',
      'real_estate_visit_reminder',
      'real_estate_feedback',
    ]

    for (const slug of slugs) {
      const template = getTemplate(slug)
      expect(template).toBeDefined()
      expect(template?.slug).toBe(slug)
      expect(template?.name.length).toBeGreaterThan(0)
      expect(template?.description.length).toBeGreaterThan(0)
      expect(template?.steps.length).toBeGreaterThan(0)
    }
  })

  it('configures real_estate_lead with keyword trigger and assign step', () => {
    const t = AUTOMATION_TEMPLATES.real_estate_lead
    expect(t.trigger_type).toBe('keyword_match')
    expect(t.steps.some((s) => s.step_type === 'send_message')).toBe(true)
    expect(t.steps.some((s) => s.step_type === 'assign_conversation')).toBe(true)
  })

  it('configures real_estate_visit_reminder and feedback with wait intervals', () => {
    const reminder = AUTOMATION_TEMPLATES.real_estate_visit_reminder
    expect(reminder.steps[0].step_type).toBe('wait')
    expect(reminder.steps[0].step_config).toMatchObject({ amount: 2, unit: 'hours' })

    const feedback = AUTOMATION_TEMPLATES.real_estate_feedback
    expect(feedback.steps[0].step_type).toBe('wait')
    expect(feedback.steps[0].step_config).toMatchObject({ amount: 1, unit: 'days' })
  })

  it('returns null for unknown template slug', () => {
    expect(getTemplate('unknown_slug_here')).toBeNull()
  })
})
