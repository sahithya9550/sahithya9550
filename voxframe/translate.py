import argparse
from pathlib import Path
from faster_whisper import WhisperModel
from transformers import M2M100ForConditionalGeneration, M2M100Tokenizer
import torch

def stamp(seconds):
    ms=max(0,round(seconds*1000))
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"

def main():
    p=argparse.ArgumentParser(description="Translate authorized local media into SRT")
    p.add_argument("input",type=Path)
    p.add_argument("--source",required=True)
    p.add_argument("--target",required=True)
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    if not a.input.is_file(): p.error("Input must be a local media file")
    if a.input.resolve()==a.output.resolve(): p.error("Output must differ from input")
    gpu=torch.cuda.is_available()
    device="cuda" if gpu else "cpu"
    speech=WhisperModel("small",device=device,compute_type="float16" if gpu else "int8")
    tokenizer=model=None
    if a.source!=a.target:
        tokenizer=M2M100Tokenizer.from_pretrained("facebook/m2m100_418M",src_lang=a.source)
        target_id=tokenizer.get_lang_id(a.target)
        model=M2M100ForConditionalGeneration.from_pretrained("facebook/m2m100_418M").to(device).eval()
    segments,_=speech.transcribe(str(a.input),language=a.source,vad_filter=True)
    with a.output.open("x",encoding="utf-8") as f:
        for i,s in enumerate(segments,1):
            text=s.text.strip()
            if model is not None:
                inputs=tokenizer(text,return_tensors="pt",truncation=True).to(device)
                with torch.inference_mode():
                    ids=model.generate(**inputs,forced_bos_token_id=target_id,max_new_tokens=256)
                text=tokenizer.batch_decode(ids,skip_special_tokens=True)[0]
            f.write(f"{i}\n{stamp(s.start)} --> {stamp(s.end)}\n{text}\n\n")
            f.flush()
            print(f"Translated through {s.end:.1f}s",flush=True)
if __name__=="__main__": main()
