package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"

	"goflow/pipeline"
)

func main() {
	inPath := flag.String("in", "", "Input data file path (.csv, .tsv, .json, .ndjson, optional .gz)")
	outPath := flag.String("out", "output.csv", "Output file path")
	specPath := flag.String("spec", "", "Optional Pipeline Spec (.spec.json) file exported from GoFlow")
	format := flag.String("format", "csv", "Output format: csv | tsv | json | ndjson | markdown")
	flag.Parse()

	if *inPath == "" {
		log.Fatal("missing required -in flag")
	}

	var steps []pipeline.Step
	if *specPath != "" {
		raw, err := os.ReadFile(*specPath)
		if err != nil {
			log.Fatalf("spec read error: %v", err)
		}
		if err := json.Unmarshal(raw, &steps); err != nil {
			log.Fatalf("spec parse error: %v", err)
		}
	}

	inRows, outRows, headers, err := pipeline.StreamExecute(*inPath, *outPath, *format, steps)
	if err != nil {
		log.Fatalf("pipeline error: %v", err)
	}
	fmt.Printf("GoFlow: streamed %d -> %d rows (%d cols) -> %s [%s]\n",
		inRows, outRows, len(headers), *outPath, *format)
}
