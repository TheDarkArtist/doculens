import { authRoutes } from '@/lib/identity'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = async (req: Request): Promise<Response> => (await authRoutes()).logout(req)
