import json
import os

import boto3

PREFIX = os.environ.get("QUEUE_PREFIX", "mail")
SPEC_PATH = os.environ.get("RESOURCES_SPEC", "/etc/localstack/init/resources.json")
ENDPOINT = os.environ.get("AWS_ENDPOINT_URL", "http://localhost:4566")
REGION = os.environ.get("AWS_DEFAULT_REGION", "us-east-2")

with open(SPEC_PATH) as handle:
    spec = json.load(handle)

options = {
    "endpoint_url": ENDPOINT,
    "region_name": REGION,
    "aws_access_key_id": "test",
    "aws_secret_access_key": "test",
}
sqs = boto3.client("sqs", **options)
s3 = boto3.client("s3", **options)

for queue in spec["queues"]:
    kind = {"FifoQueue": "true"} if queue["fifo"] else {}
    dlq_url = sqs.create_queue(
        QueueName=f"{PREFIX}-{queue['dlq']}", Attributes=kind
    )["QueueUrl"]
    dlq_arn = sqs.get_queue_attributes(
        QueueUrl=dlq_url, AttributeNames=["QueueArn"]
    )["Attributes"]["QueueArn"]
    redrive = {
        "deadLetterTargetArn": dlq_arn,
        "maxReceiveCount": spec["maxReceiveCount"],
    }
    sqs.create_queue(
        QueueName=f"{PREFIX}-{queue['name']}",
        Attributes={
            **kind,
            "VisibilityTimeout": spec["visibilityTimeout"],
            "RedrivePolicy": json.dumps(redrive),
        },
    )

bucket = f"{PREFIX}-attachments"
try:
    s3.create_bucket(
        Bucket=bucket, CreateBucketConfiguration={"LocationConstraint": REGION}
    )
except s3.exceptions.BucketAlreadyOwnedByYou:
    pass
s3.put_bucket_cors(Bucket=bucket, CORSConfiguration={"CORSRules": spec["bucketCors"]})
