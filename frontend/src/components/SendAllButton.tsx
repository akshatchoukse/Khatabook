import { Send } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, type ButtonProps } from '@/components/ui/button'

/** Global entry point to the manual bulk-reminder flow. Never sends anything by itself. */
export function SendAllButton({ label = 'Send Notifications to All', ...props }: ButtonProps & { label?: string }) {
  const navigate = useNavigate()
  return (
    <Button onClick={() => navigate('/reminders')} {...props}>
      <Send />
      {label}
    </Button>
  )
}
