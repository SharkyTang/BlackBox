import {
  convertClassic,
  type ClassicId,
  type ClassicOptions,
  type ClassicResult,
} from '../core/classic/engine'
import { convertCodec, countText, type CodecId, type CodecOptions } from '../core/codecs'

export type Job = {
  id: CodecId | ClassicId
  input: string
  decode: boolean
  params: ClassicOptions
  options: CodecOptions
  classic: boolean
}
export type Answer = {
  text: string
  warning?: string
  error?: string
  demo?: ClassicResult
  count?: ReturnType<typeof countText>
}
export function transform({ id, input, decode, params, options, classic }: Job): Answer {
  try {
    const demo = classic ? convertClassic(id as ClassicId, input, decode, params) : undefined
    const { text, warning } = demo ?? convertCodec(id as CodecId, input, decode, options)
    return { text, warning, demo, count: countText(decode ? text : input) }
  } catch (error) {
    return { text: '', error: error instanceof Error ? error.message : '转换失败，请检查输入。' }
  }
}
