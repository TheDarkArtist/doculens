import { v4 as uuid } from 'uuid'
import { after } from 'next/server'
import { getPresignedUploadUrl } from '@/lib/storage'
import { ok, err, type Result } from '@/lib/result'
import { inngest } from '@/inngest/client'
import { sendServerEvent } from '@tdacorp/prism-sdk/server'
import { env } from '@/lib/env'
import { mayTrackAnalytics } from '@/lib/analytics-consent'
import * as documentRepo from './document.repository'
import { createAuditLog } from '@/features/audit/audit.repository'
import type { Actor } from '@/lib/auth'
import type { CreateDocumentInput, UploadUrlInput } from './document.types'

export async function generateUploadUrl(
  tenantId: string,
  input: UploadUrlInput
): Promise<Result<{ url: string; key: string; expiresIn: number }>> {
  const documentId = uuid()
  const key = `${tenantId}/${documentId}/${input.filename}`

  try {
    const presigned = await getPresignedUploadUrl(key, input.mimeType)
    return ok(presigned)
  } catch (e) {
    return err('Failed to generate upload URL')
  }
}

export async function createDocument(
  tenantId: string,
  actor: Actor,
  input: CreateDocumentInput,
  requestHeaders?: Headers
) {
  try {
    const doc = await documentRepo.createDocument(
      tenantId,
      actor,
      input
    )

    await createAuditLog({
      tenantId,
      actor,
      documentId: doc.id,
      action: 'document.uploaded',
      details: {
        filename: input.filename,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
      },
    })

    if (env.PRISM_ENDPOINT && env.PRISM_SECRET_KEY && mayTrackAnalytics(requestHeaders)) {
      // after(): runs post-response, so a slow Prism cannot delay or fail the upload.
      after(async () => {
        try {
          const sent = await sendServerEvent({
            endpoint: env.PRISM_ENDPOINT,
            secretKey: env.PRISM_SECRET_KEY,
            anchor: { kind: 'userId', value: actor.id },
            name: 'document_uploaded',
          })
          if (!sent.ok) console.error('[prism] document_uploaded not sent:', sent.error)
        } catch (e) {
          console.error('[prism] document_uploaded failed:', e)
        }
      })
    }

    try {
      await inngest.send({
        name: 'document/uploaded',
        data: { documentId: doc.id, tenantId },
      })
    } catch (e) {
      console.error('[inngest] Failed to send event:', e)
    }

    return ok(doc)
  } catch (e) {
    console.error('[document.service] createDocument failed:', e)
    return err('Failed to create document')
  }
}

export async function listDocuments(
  tenantId: string,
  input: Parameters<typeof documentRepo.listDocuments>[1]
) {
  return ok(await documentRepo.listDocuments(tenantId, input))
}
