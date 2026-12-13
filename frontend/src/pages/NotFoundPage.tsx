import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  return (
    <div className="grid min-h-[60dvh] place-items-center text-center">
      <div>
        <p className="text-5xl font-semibold text-primary">404</p>
        <p className="mt-2 text-muted">This page does not exist.</p>
        <Button asChild className="mt-6">
          <Link to="/">Go to dashboard</Link>
        </Button>
      </div>
    </div>
  )
}
