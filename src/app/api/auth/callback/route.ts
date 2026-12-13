import { authRoutes } from '@/lib/identity'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = async (req: Request): Promise<Response> => (await authRoutes()).callback(req)
